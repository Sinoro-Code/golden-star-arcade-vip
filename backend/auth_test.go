package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestValidateAccountRules(t *testing.T) {
	taipei := time.FixedZone("CST", 8*3600)
	refNow := time.Date(2026, 12, 2, 12, 0, 0, 0, taipei)

	tests := []struct {
		name    string
		account string
		wantErr error
		wantROC int
		wantSer int
	}{
		{"valid arbitrary 8 digits (dev)", "12345678", nil, 0, 0},
		{"valid 8-digit adult", "80100301", nil, 80, 1},
		{"valid 8-digit older adult", "75061802", nil, 75, 2},
		{"valid 8-digit ROC 97", "97120205", nil, 97, 5},
		{"valid 8-digit ROC 97 Dec 3", "97120301", nil, 97, 1},
		{"valid 9-digit ROC 100", "100051201", nil, 100, 1},
		{"valid leap year Feb 29 (ROC 81 = 1992)", "81022901", nil, 81, 1},
		{"non-leap Feb 29 allowed in dev (no ROC parse)", "82022901", nil, 0, 0},
		{"too short 7 digits", "8010031", ErrAccountFormat, 0, 0},
		{"too long 10 digits", "1001003011", ErrAccountFormat, 0, 0},
		{"non-digit letter", "8010030A", ErrAccountFormat, 0, 0},
		{"serial 00 allowed in dev", "80100300", nil, 0, 0},
		{"month 13 allowed in dev", "80130301", nil, 0, 0},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			parsed, err := ValidateAccount(tc.account, refNow)
			if err != tc.wantErr {
				t.Fatalf("ValidateAccount(%q) err = %v, want %v", tc.account, err, tc.wantErr)
			}
			if tc.wantErr == nil {
				if parsed.ROCYear != tc.wantROC || parsed.Serial != tc.wantSer {
					t.Fatalf("parsed = %+v, want ROC=%d serial=%d", parsed, tc.wantROC, tc.wantSer)
				}
			}
		})
	}
}

func TestValidatePasswordRules(t *testing.T) {
	if err := ValidatePassword("4827"); err != nil {
		t.Fatalf("expected valid 4-digit password, got %v", err)
	}
	for _, bad := range []string{"", "123", "12345", "12a4", "１２３４"} {
		if err := ValidatePassword(bad); err != ErrPasswordFormat {
			t.Fatalf("ValidatePassword(%q) = %v, want ErrPasswordFormat", bad, err)
		}
	}
}

func TestLoginBootstrapETagAndClaimFlow(t *testing.T) {
	srv := &Server{
		store:     NewStore("test-pepper"),
		sse:       NewSSEHub(),
		secret:    []byte("test-secret"),
		mediaDir:  "./static/media",
		startedAt: time.Now(),
	}
	handler := buildRouter(srv)

	// 1. Reject invalid 7-digit account format with 400
	body, _ := json.Marshal(map[string]any{
		"account":  "1234567",
		"password": "0000",
	})
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", bytes.NewReader(body)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("7-digit account login status = %d, want 400", rec.Code)
	}

	// 2. Arbitrary 8-digit account + 4-digit password login in dev stage
	body, _ = json.Marshal(map[string]any{
		"account":  "12345678",
		"password": "0000",
	})
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", bytes.NewReader(body)))
	if rec.Code != http.StatusOK {
		t.Fatalf("valid login status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var loginResp struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &loginResp)
	if loginResp.Token == "" {
		t.Fatal("missing auth token")
	}

	// 3. Bootstrap returns ETag
	req := httptest.NewRequest(http.MethodGet, "/api/v1/bootstrap", nil)
	req.Header.Set("Authorization", "Bearer "+loginResp.Token)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("bootstrap status = %d", rec.Code)
	}
	etag := rec.Header().Get("ETag")
	if etag == "" {
		t.Fatal("expected ETag header")
	}

	// 4. Conditional request returns 304 Not Modified (0-byte payload!)
	req304 := httptest.NewRequest(http.MethodGet, "/api/v1/bootstrap", nil)
	req304.Header.Set("Authorization", "Bearer "+loginResp.Token)
	req304.Header.Set("If-None-Match", etag)
	rec304 := httptest.NewRecorder()
	handler.ServeHTTP(rec304, req304)
	if rec304.Code != http.StatusNotModified {
		t.Fatalf("conditional bootstrap status = %d, want 304", rec304.Code)
	}

	// 5. Claim prize invalidates ETag cleanly
	reqClaim := httptest.NewRequest(http.MethodPost, "/api/v1/me/prizes/pz-1/claim", nil)
	reqClaim.Header.Set("Authorization", "Bearer "+loginResp.Token)
	recClaim := httptest.NewRecorder()
	handler.ServeHTTP(recClaim, reqClaim)
	if recClaim.Code != http.StatusOK {
		t.Fatalf("claim status = %d, body = %s", recClaim.Code, recClaim.Body.String())
	}

	reqAfter := httptest.NewRequest(http.MethodGet, "/api/v1/bootstrap", nil)
	reqAfter.Header.Set("Authorization", "Bearer "+loginResp.Token)
	reqAfter.Header.Set("If-None-Match", etag)
	recAfter := httptest.NewRecorder()
	handler.ServeHTTP(recAfter, reqAfter)
	if recAfter.Code != http.StatusOK {
		t.Fatalf("bootstrap after claim status = %d, want 200", recAfter.Code)
	}
}
