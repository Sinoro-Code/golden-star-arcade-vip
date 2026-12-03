package main

import (
	"fmt"
	"net/http"
	"sync"
	"time"
)

// SSEHub broadcasts ultra-compact (~45 byte) version-change notifications only
// when server state actually mutates. Clients pause/close SSE when hidden to
// preserve battery and cellular radio sleep states.
type SSEHub struct {
	mu      sync.RWMutex
	clients map[chan string]struct{}
}

func NewSSEHub() *SSEHub {
	return &SSEHub{clients: make(map[chan string]struct{})}
}

func (h *SSEHub) Broadcast(version int64, scope string) {
	msg := fmt.Sprintf("event: sync\ndata: {\"version\":%d,\"scope\":\"%s\"}\n\n", version, scope)
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.clients {
		select {
		case ch <- msg:
		default:
			// Drop if client buffer is full; client will resync via ETag on next focus.
		}
	}
}

func (h *SSEHub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	ch := make(chan string, 4)
	h.mu.Lock()
	h.clients[ch] = struct{}{}
	h.mu.Unlock()

	defer func() {
		h.mu.Lock()
		delete(h.clients, ch)
		h.mu.Unlock()
	}()

	// Initial retry hint (10s backoff) to avoid aggressive battery-draining reconnect loops
	_, _ = fmt.Fprint(w, "retry: 10000\n: connected\n\n")
	flusher.Flush()

	// Long 45s keepalive minimizes mobile radio wake-ups
	ticker := time.NewTicker(45 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case msg := <-ch:
			_, _ = fmt.Fprint(w, msg)
			flusher.Flush()
		case <-ticker.C:
			_, _ = fmt.Fprint(w, ": ping\n\n")
			flusher.Flush()
		}
	}
}
