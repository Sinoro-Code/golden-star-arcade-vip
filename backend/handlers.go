package main

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

type Server struct {
	store     *Store
	sse       *SSEHub
	secret    []byte
	mediaDir  string
	startedAt time.Time
}

var gzipPool = sync.Pool{
	New: func() any {
		w, _ := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
		return w
	},
}

func (s *Server) writeJSON(w http.ResponseWriter, r *http.Request, status int, etag string, payload any) {
	if etag != "" {
		w.Header().Set("ETag", etag)
		w.Header().Set("Cache-Control", "private, max-age=0, must-revalidate")
		if r.Header.Get("If-None-Match") == etag {
			w.WriteHeader(http.StatusNotModified)
			return
		}
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Vary", "Accept-Encoding")

	data, err := json.Marshal(payload)
	if err != nil {
		http.Error(w, `{"error":"serialization failed"}`, http.StatusInternalServerError)
		return
	}

	// Only gzip responses >= 512 bytes to save CPU/battery on tiny payloads
	if len(data) >= 512 && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		w.WriteHeader(status)
		gz := gzipPool.Get().(*gzip.Writer)
		gz.Reset(w)
		_, _ = gz.Write(data)
		_ = gz.Close()
		gzipPool.Put(gz)
		return
	}

	w.WriteHeader(status)
	_, _ = w.Write(data)
}

func (s *Server) writeError(w http.ResponseWriter, r *http.Request, status int, code, msg string) {
	s.writeJSON(w, r, status, "", map[string]string{
		"code":  code,
		"error": msg,
	})
}

func (s *Server) requireAuth(r *http.Request) (TokenClaims, error) {
	auth := r.Header.Get("Authorization")
	if strings.HasPrefix(auth, "Bearer ") {
		return VerifyToken(strings.TrimPrefix(auth, "Bearer "), s.secret, time.Now())
	}
	if q := r.URL.Query().Get("token"); q != "" {
		return VerifyToken(q, s.secret, time.Now())
	}
	return TokenClaims{}, ErrUnauthorized
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		s.writeError(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "僅支援 POST 請求")
		return
	}

	var req struct {
		Account    string `json:"account"`
		Password   string `json:"password"`
		Confirmed18 bool  `json:"confirmed18"`
	}
	dec := json.NewDecoder(io.LimitReader(r.Body, 4096))
	if err := dec.Decode(&req); err != nil {
		s.writeError(w, r, http.StatusBadRequest, "INVALID_JSON", "請求資料格式錯誤")
		return
	}

	if !req.Confirmed18 {
		s.writeError(w, r, http.StatusForbidden, "AGE_DECLARATION_REQUIRED", "請先勾選確認您已年滿 18 歲")
		return
	}

	parsed, err := ValidateAccount(req.Account, time.Now())
	if err != nil {
		code := "ACCOUNT_INVALID"
		status := http.StatusBadRequest
		if err == ErrUnderAge {
			code = "UNDER_AGE_18"
			status = http.StatusForbidden
		}
		s.writeError(w, r, status, code, err.Error())
		return
	}

	if err := ValidatePassword(req.Password); err != nil {
		s.writeError(w, r, http.StatusBadRequest, "PASSWORD_INVALID", err.Error())
		return
	}

	member, ok := s.store.Authenticate(req.Account, req.Password)
	if !ok {
		s.writeError(w, r, http.StatusUnauthorized, "INVALID_CREDENTIALS", ErrInvalidCreds.Error())
		return
	}

	token, err := SignToken(TokenClaims{
		Account: member.Account,
		Tier:    member.Tier,
		Exp:     time.Now().Add(7 * 24 * time.Hour).Unix(),
	}, s.secret)
	if err != nil {
		s.writeError(w, r, http.StatusInternalServerError, "TOKEN_ERROR", "憑證簽發失敗")
		return
	}

	s.writeJSON(w, r, http.StatusOK, "", map[string]any{
		"token":  token,
		"member": member,
		"parsed": parsed,
	})
}

// handleBootstrap returns all initial member views in ONE single gzipped HTTP round-trip
// with ETag 304 support — drastically reducing cellular radio wake time and cold-start latency.
func (s *Server) handleBootstrap(w http.ResponseWriter, r *http.Request) {
	claims, err := s.requireAuth(r)
	if err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	member, ok := s.store.GetMember(claims.Account)
	if !ok {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", ErrUnauthorized.Error())
		return
	}

	etag := s.store.ETag("boot-" + claims.Account)
	if r.Header.Get("If-None-Match") == etag {
		w.Header().Set("ETag", etag)
		w.WriteHeader(http.StatusNotModified)
		return
	}

	prizes := s.store.GetMemberPrizes(claims.Account)
	unclaimedCount := 0
	claimedCount := 0
	for _, p := range prizes {
		if p.Status == "unclaimed" {
			unclaimedCount++
		} else {
			claimedCount++
		}
	}

	s.writeJSON(w, r, http.StatusOK, etag, map[string]any{
		"version":       s.store.Version(),
		"serverTime":    time.Now().Format(time.RFC3339),
		"member":        member,
		"jackpotPhotos": s.store.GetPhotos(),
		"jackpotVideos": s.store.GetVideos(),
		"specialEvents": s.store.GetSpecialEvents(),
		"limitedEvents": s.store.GetLimitedEvents(),
		"raffleWinners": s.store.GetRaffleWinners(),
		"myPrizes": map[string]any{
			"total":     len(prizes),
			"unclaimed": unclaimedCount,
			"claimed":   claimedCount,
			"items":     prizes,
		},
	})
}

func (s *Server) handlePhotos(w http.ResponseWriter, r *http.Request) {
	if _, err := s.requireAuth(r); err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	s.writeJSON(w, r, http.StatusOK, s.store.ETag("photos"), map[string]any{
		"items": s.store.GetPhotos(),
	})
}

func (s *Server) handleVideos(w http.ResponseWriter, r *http.Request) {
	if _, err := s.requireAuth(r); err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	s.writeJSON(w, r, http.StatusOK, s.store.ETag("videos"), map[string]any{
		"items": s.store.GetVideos(),
	})
}

func (s *Server) handleSpecialEvents(w http.ResponseWriter, r *http.Request) {
	if _, err := s.requireAuth(r); err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	s.writeJSON(w, r, http.StatusOK, s.store.ETag("special"), map[string]any{
		"items": s.store.GetSpecialEvents(),
	})
}

func (s *Server) handleLimitedEvents(w http.ResponseWriter, r *http.Request) {
	if _, err := s.requireAuth(r); err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	s.writeJSON(w, r, http.StatusOK, s.store.ETag("limited"), map[string]any{
		"items": s.store.GetLimitedEvents(),
	})
}

func (s *Server) handleRaffleWinners(w http.ResponseWriter, r *http.Request) {
	if _, err := s.requireAuth(r); err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	s.writeJSON(w, r, http.StatusOK, s.store.ETag("raffle"), map[string]any{
		"items": s.store.GetRaffleWinners(),
	})
}

func (s *Server) handleMyPrizes(w http.ResponseWriter, r *http.Request) {
	claims, err := s.requireAuth(r)
	if err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	filter := r.URL.Query().Get("status")
	all := s.store.GetMemberPrizes(claims.Account)
	filtered := make([]MemberPrize, 0, len(all))
	unclaimed, claimed := 0, 0
	for _, p := range all {
		if p.Status == "unclaimed" {
			unclaimed++
		} else {
			claimed++
		}
		if filter == "" || filter == "all" || p.Status == filter {
			filtered = append(filtered, p)
		}
	}
	s.writeJSON(w, r, http.StatusOK, s.store.ETag("prizes-"+claims.Account+"-"+filter), map[string]any{
		"total":     len(all),
		"unclaimed": unclaimed,
		"claimed":   claimed,
		"items":     filtered,
	})
}

func (s *Server) handleClaimPrize(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		s.writeError(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "僅支援 POST 請求")
		return
	}
	claims, err := s.requireAuth(r)
	if err != nil {
		s.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
		return
	}
	// Path: /api/v1/me/prizes/{id}/claim
	trimmed := strings.TrimPrefix(r.URL.Path, "/api/v1/me/prizes/")
	prizeID := strings.TrimSuffix(trimmed, "/claim")
	if prizeID == "" || strings.Contains(prizeID, "/") {
		s.writeError(w, r, http.StatusBadRequest, "INVALID_PRIZE_ID", "獎項編號無效")
		return
	}
	updated, ok := s.store.MarkPrizeClaimed(claims.Account, prizeID)
	if !ok {
		s.writeError(w, r, http.StatusNotFound, "PRIZE_NOT_CLAIMABLE", "查無可核銷之未領取獎項")
		return
	}
	s.sse.Broadcast(s.store.Version(), "prizes")
	s.writeJSON(w, r, http.StatusOK, "", map[string]any{
		"prize":   updated,
		"version": s.store.Version(),
	})
}

func (s *Server) handleMedia(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(strings.TrimPrefix(r.URL.Path, "/media/"))
	if name == "" || name == "." || name == "/" {
		http.NotFound(w, r)
		return
	}
	fullPath := filepath.Join(s.mediaDir, name)
	f, err := os.Open(fullPath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	stat, err := f.Stat()
	if err != nil || stat.IsDir() {
		http.NotFound(w, r)
		return
	}

	switch filepath.Ext(name) {
	case ".webp":
		w.Header().Set("Content-Type", "image/webp")
	case ".jpg", ".jpeg":
		w.Header().Set("Content-Type", "image/jpeg")
	case ".mp4":
		w.Header().Set("Content-Type", "video/mp4")
	}
	// Aggressive immutable caching eliminates redundant radio & disk transfers
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	// http.ServeContent natively supports HTTP 206 Partial Content Range requests for instant video seeking!
	http.ServeContent(w, r, name, stat.ModTime(), f)
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	s.writeJSON(w, r, http.StatusOK, "", map[string]any{
		"status":      "ok",
		"uptimeSec":   int64(time.Since(s.startedAt).Seconds()),
		"allocMB":     float64(ms.Alloc) / 1024 / 1024,
		"sysMB":       float64(ms.Sys) / 1024 / 1024,
		"goroutines":  runtime.NumGoroutine(),
		"dataVersion": s.store.Version(),
	})
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Expose-Headers", "ETag")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
