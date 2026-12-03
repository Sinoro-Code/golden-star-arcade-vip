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
		{"valid 8-digit adult", "80100301", nil, 80, 1},
		{"valid 8-digit older adult", "75061802", nil, 75, 2},
		{"valid 8-digit turning 18 today", "97120205", nil, 97, 5},
		{"under 18 by 1 day", "97120301", ErrUnderAge, 0, 0},
		{"valid 9-digit under 18 (ROC 100)", "100051201", ErrUnderAge, 0, 0},
		{"valid leap year Feb 29 (ROC 81 = 1992)", "81022901", nil, 81, 1},
		{"invalid non-leap Feb 29 (ROC 82 = 1993)", "82022901", ErrAccountDate, 0, 0},
		{"too short 7 digits", "8010031", ErrAccountFormat, 0, 0},
		{"too long 10 digits", "1001003011", ErrAccountFormat, 0, 0},
		{"non-digit letter", "8010030A", ErrAccountFormat, 0, 0},
		{"serial 00 invalid", "80100300", ErrAccountSerial, 0, 0},
		{"invalid month 13", "80130301", ErrAccountDate, 0, 0},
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

	// 1. Reject underage login
	body, _ := json.Marshal(map[string]any{
		"account":     "100051201",
		"password":    "1234",
		"confirmed18": true,
	})
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", bytes.NewReader(body)))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("underage login status = %d, want 403", rec.Code)
	}

	// 2. Valid adult login
	body, _ = json.Marshal(map[string]any{
		"account":     "80100301",
		"password":    "4827",
		"confirmed18": true,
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
	reqClaim := httptest.NewRequest(http.MethodPost, "/api/v1/me/prizes/pz-801/claim", nil)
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
