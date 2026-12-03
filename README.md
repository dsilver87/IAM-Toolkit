# IAM Toolkit
Edge / Chrome extension (opens in a full tab) for identity engineering. Runs entirely in the browser; nothing is sent anywhere.

**Saviynt:** Advance Config rule builder (import, bracket grouping, saved rules) and a CSV creator for user import files.
**Microsoft:** Entra user and device dynamic-group rule builders (import, efficiency tips), Graph query builder, Graph batch builder.
**Decoders:** GUID / ImmutableId, SID, userAccountControl, JWT, Base64 / URL. **Time:** cron, time converter. **Tools:** list compare, diff, JSON, password generator.

## Install
- **Chrome Web Store:** coming soon.
- **From GitHub:** download `iam-toolkit.zip` from the latest [release](https://github.com/dsilver87/IAM-Toolkit/releases), unzip it into a new folder, then open `chrome://extensions` (Chrome) or `edge://extensions` (Edge), turn on Developer mode, choose **Load unpacked** and pick the unzipped folder.
- **Update:** download the new zip, replace the folder's contents and click the reload icon on the extension card. Saved items are kept.

Click the toolbar icon (or press Alt+Shift+Y) to open the toolkit. The cog menu has Settings (theme, backup and restore of saved items), the guide and What's new.

## Permissions
`storage` (saved items, settings), `clipboardWrite`. No host permissions, no network access.

## Development
Plain ES modules, no build step. Logic lives in `lib/` with vitest tests (`*.test.js`).
- `npm i -D vitest && npx vitest run` — unit tests.
- `python3 dev/smoke.py [--shots dir]` — loads the extension in headless Chrome, tours every view, checks drafts / examples / time zones, fails on any console error (needs `pip install playwright` and Chrome).
- `dev/release.sh <version>` — requires a changelog entry first; stamps manifest version and build date, runs tests, builds `../iam-toolkit.zip`.
- `dev/store-zip.sh` — builds `../iam-toolkit-store.zip` with `manifest.json` at the root, ready for the Chrome Web Store.

## Privacy and licence
Nothing is collected or sent anywhere: see [PRIVACY.md](PRIVACY.md). Released under the [MIT licence](LICENSE). Not affiliated with or endorsed by Saviynt or Microsoft; product names are used only to describe what the tools work with.
