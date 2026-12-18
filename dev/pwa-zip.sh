#!/usr/bin/env bash
# Usage: dev/pwa-zip.sh [outdir]   — builds the web / PWA version from the same source as the extension: ../iam-toolkit-pwa/ and ../iam-toolkit-pwa.zip
# The site works from any folder (all paths are relative), so it can sit at the root or in a subfolder of GitHub Pages.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$PWD"
V="$(grep -oE '"version": "[^"]+"' manifest.json | head -1 | cut -d'"' -f4)"
OUT="${1:-../iam-toolkit-pwa}"; rm -rf "$OUT"; mkdir -p "$OUT"
# the app's files: everything except the extension-only and dev files
tar -c --exclude='./dev' --exclude='./store' --exclude='./node_modules' --exclude='./.git' --exclude='./.github' --exclude='*.test.js' \
  --exclude='./manifest.json' --exclude='./background.js' --exclude='./options.html' --exclude='./options.js' --exclude='./README.md' --exclude='./PRIVACY.md' --exclude='./LICENSE' --exclude='./.gitignore' . | tar -x -C "$OUT"
cp dev/pwa/icon192.png dev/pwa/icon512.png "$OUT/icons/"
cp dev/pwa/manifest.webmanifest "$OUT/"
sed "s/__VERSION__/$V/g" dev/pwa/shim.js > "$OUT/shim.js"
cp "$OUT/panel.html" "$OUT/index.html"
# each page loads the shim first; the main page is also the installable app
for f in index.html panel.html guide.html whatsnew.html; do
  sed -i 's|<script src="theme.js"></script>|<script src="shim.js"></script>\n<script src="theme.js"></script>|' "$OUT/$f"
done
sed -i 's|<meta charset="utf-8">|<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/icon192.png"><meta name="theme-color" content="#14171c">|' "$OUT/index.html"
( cd "$OUT" && FILES="$(find . -type f ! -name sw.js | sed 's|^\./||' | sort | python3 -c 'import sys,json;print(json.dumps(["./"]+[l.strip() for l in sys.stdin]))')"
  sed "s/__VERSION__/$V/; s|__FILES__|$FILES|" "$SRC/dev/pwa/sw.js" > sw.js )
rm -f "$OUT.zip"; ( cd "$OUT" && zip -qr "../$(basename "$OUT").zip" . )
echo "Built $OUT.zip for $V ($(find "$OUT" -type f | wc -l) files)"
