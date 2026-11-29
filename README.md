# IAM Toolkit
Edge / Chrome extension (opens in a full tab) for identity engineering. Runs entirely in the browser; nothing is sent anywhere.

**Saviynt:** Advance Config rule builder (import, bracket grouping, saved rules) and a CSV creator for user import files.
**Microsoft:** Entra user and device dynamic-group rule builders (import, efficiency tips), Graph query builder, Graph batch builder.
**Decoders:** GUID / ImmutableId, SID, userAccountControl, JWT, Base64 / URL. **Time:** cron, time converter. **Tools:** list compare, diff, JSON, password generator.

## Install (unpacked)
edge://extensions → Developer mode → Load unpacked → choose this folder. The cog menu has Settings (theme, backup and restore of saved items), the guide and What's new.

## Permissions
`storage` (saved items, settings), `clipboardWrite`. No host permissions, no network access.

## Development
Plain ES modules, no build step. Logic lives in `lib/` with vitest tests (`*.test.js`).
- `npm i -D vitest && npx vitest run` — unit tests.
- `python3 dev/smoke.py [--shots dir]` — loads the extension in headless Chrome, tours every view, checks drafts / examples / time zones, fails on any console error (needs `pip install playwright` and Chrome).
- `dev/release.sh <version>` — requires a changelog entry first; stamps manifest version and build date, runs tests, builds `../iam-toolkit.zip`.
- Not yet in git: run `git init` here; `.gitignore` is ready. Tag `1.0.0-alpha` after the Edge desktop pass.
