#!/usr/bin/env bash
# Usage: dev/firefox-zip.sh — builds ../iam-toolkit-firefox.zip for addons.mozilla.org (AMO).
# Same code as the Chrome build; only manifest.json is changed for Firefox (event-page background, add-on id, data collection declaration).
set -euo pipefail
cd "$(dirname "$0")/.."
T="$(mktemp -d)"; OUT="$(pwd)/../iam-toolkit-firefox.zip"; rm -f "$OUT"
tar cf - --exclude='*.test.js' --exclude=dev --exclude=store --exclude=node_modules --exclude=.git --exclude=.github --exclude='*.md' --exclude=LICENSE --exclude=.gitignore --exclude='*.zip' --exclude=.DS_Store --exclude=__pycache__ . | tar xf - -C "$T"
python3 - "$T/manifest.json" <<'PY'
import json, sys
p = sys.argv[1]; m = json.load(open(p))
m["background"] = {"scripts": ["background.js"]}
m.pop("version_name", None)
m["browser_specific_settings"] = {"gecko": {"id": "iam-toolkit@dsilver87.github.io", "strict_min_version": "140.0",
                                             "data_collection_permissions": {"required": ["none"]}},
                                  "gecko_android": {"strict_min_version": "142.0"}}
json.dump(m, open(p, "w"), indent=2)
PY
(cd "$T" && zip -qr "$OUT" .)
echo "$T"; unzip -l "$OUT" | tail -1
