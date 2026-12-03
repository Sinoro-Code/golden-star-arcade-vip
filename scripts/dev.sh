#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "[1/2] Starting ultra-low-latency Go backend on :8787 ..."
(
  cd "$ROOT_DIR/backend"
  go run .
) &
BACK_PID=$!

trap 'kill "$BACK_PID" 2>/dev/null || true' EXIT

echo "[2/2] Starting Vite frontend dev server on :5173 ..."
cd "$ROOT_DIR/app"
npm run dev
