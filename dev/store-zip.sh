#!/usr/bin/env bash
# Usage: dev/store-zip.sh — builds ../iam-toolkit-store.zip with manifest.json at the zip root (Chrome Web Store / Edge Add-ons upload)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="../iam-toolkit-store.zip"; rm -f "$OUT"
zip -qr "$OUT" . -x '*.test.js' 'dev/*' 'store/*' 'node_modules/*' '.git/*' '.github/*' '*.md' 'LICENSE' '.gitignore' '*.zip' '.DS_Store' '__pycache__/*'
unzip -l "$OUT" | tail -1
