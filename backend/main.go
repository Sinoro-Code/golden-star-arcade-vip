package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func buildRouter(srv *Server) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/health", srv.handleHealth)
	mux.HandleFunc("/api/v1/auth/login", srv.handleLogin)
	mux.HandleFunc("/api/v1/bootstrap", srv.handleBootstrap)
	mux.HandleFunc("/api/v1/jackpots/photos", srv.handlePhotos)
	mux.HandleFunc("/api/v1/jackpots/videos", srv.handleVideos)
	mux.HandleFunc("/api/v1/events/special", srv.handleSpecialEvents)
	mux.HandleFunc("/api/v1/events/limited", srv.handleLimitedEvents)
	mux.HandleFunc("/api/v1/raffle/winners", srv.handleRaffleWinners)
	mux.HandleFunc("/api/v1/me/prizes", srv.handleMyPrizes)
	mux.HandleFunc("/api/v1/me/prizes/", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/claim") {
			srv.handleClaimPrize(w, r)
			return
		}
		http.NotFound(w, r)
	})
	mux.HandleFunc("/api/v1/stream", func(w http.ResponseWriter, r *http.Request) {
		if _, err := srv.requireAuth(r); err != nil {
			srv.writeError(w, r, http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
			return
		}
		srv.sse.ServeHTTP(w, r)
	})
	mux.HandleFunc("/media/", srv.handleMedia)

	// Optional static frontend serving when built into ../app/dist
	distDir := os.Getenv("FRONTEND_DIST")
	if distDir != "" {
		fs := http.FileServer(http.Dir(distDir))
		mux.Handle("/", fs)
	}

	return withCORS(mux)
}

func main() {
	addr := os.Getenv("PORT")
	if addr == "" {
		addr = "8787"
	}
	if !strings.HasPrefix(addr, ":") {
		addr = ":" + addr
	}

	secret := os.Getenv("AUTH_SECRET")
	if secret == "" {
		secret = "golden-star-arcade-18plus-dev-hmac-secret-change-in-prod"
	}
	pepper := os.Getenv("PASSWORD_PEPPER")
	if pepper == "" {
		pepper = "golden-star-pepper-v1"
	}

	mediaDir := os.Getenv("MEDIA_DIR")
	if mediaDir == "" {
		exe, _ := os.Executable()
		candidate := filepath.Join(filepath.Dir(exe), "static", "media")
		if _, err := os.Stat(candidate); err == nil {
			mediaDir = candidate
		} else {
			mediaDir = filepath.Join(".", "static", "media")
		}
	}

	srv := &Server{
		store:     NewStore(pepper),
		sse:       NewSSEHub(),
		secret:    []byte(secret),
		mediaDir:  mediaDir,
		startedAt: time.Now(),
	}

	httpServer := &http.Server{
		Addr:              addr,
		Handler:           buildRouter(srv),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	log.Printf("[GoldenStar Backend] listening on http://127.0.0.1%s (media: %s)", addr, mediaDir)
	if err := httpServer.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
