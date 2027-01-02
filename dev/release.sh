#!/usr/bin/env bash
# Usage: dev/release.sh 0.24.1   — stamps version + build date, runs tests, builds ../iam-toolkit.zip
set -euo pipefail
V="${1:?usage: dev/release.sh <version> [version name, e.g. 2.0.0-alpha.1]}"
VN="${2:-$V}"
cd "$(dirname "$0")/.."
grep -q "version: \"$V\"" changelog.js || { echo "changelog.js has no entry for $V — add one first"; exit 1; }
sed -i -E "s/\"version\": \"[^\"]*\"/\"version\": \"$V\"/; s/\"version_name\": \"[^\"]*\"/\"version_name\": \"$VN\"/" manifest.json
printf 'export const BUILD_DATE = "%s";\n' "$(date +%F)" > buildinfo.js
if [ -d node_modules/vitest ] || command -v vitest >/dev/null; then npx vitest run; else echo "(vitest not installed - skipping tests)"; fi
NAME="$(basename "$PWD")"; OUT="../iam-toolkit.zip"; rm -f "$OUT"
( cd .. && zip -qr iam-toolkit.zip "$NAME" -x '*.test.js' '*/dev/*' '*/store/*' '*/node_modules/*' '*/.git/*' )
echo "Built $OUT for $V"
