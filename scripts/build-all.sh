#!/usr/bin/env bash
set -euo pipefail

# Cross-platform build helper for Tauri v2 (Android, iOS, Windows, macOS)
# Usage: ./scripts/build-all.sh [android|ios|desktop|backend]

TARGET="${1:-desktop}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

case "$TARGET" in
  backend)
    cd "$ROOT_DIR/backend"
    CGO_ENABLED=0 go build -ldflags="-s -w" -o arcade-backend .
    echo "Built backend binary: $ROOT_DIR/backend/arcade-backend"
    ;;
  desktop)
    cd "$ROOT_DIR/app"
    npm run build
    npx tauri build
    echo "Built native desktop installer for current OS (Windows MSI/NSIS or macOS DMG)"
    ;;
  android)
    cd "$ROOT_DIR/app"
    [ -d "src-tauri/gen/android" ] || npx tauri android init
    npx tauri android build --apk
    echo "Built Android APK/AAB under app/src-tauri/gen/android/app/build/outputs/"
    ;;
  ios)
    cd "$ROOT_DIR/app"
    [ -d "src-tauri/gen/apple" ] || npx tauri ios init
    npx tauri ios build
    echo "Built iOS IPA under app/src-tauri/gen/apple/build/ (requires macOS + Xcode)"
    ;;
  *)
    echo "Unknown target: $TARGET (use backend | desktop | android | ios)"
    exit 1
    ;;
esac
