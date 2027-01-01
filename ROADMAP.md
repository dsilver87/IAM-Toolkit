# IAM Toolkit 2.0 roadmap

2.0 ships when **workspaces**, **storage v2** and the **layout and shell redesign** land together. Everything else can arrive in 1.x or 2.x. Staying offline with no credentials is part of the design, so nothing here signs in to a tenant or to Saviynt. The API tester idea is out of 2.0.

Sizes: S is under half a day, M about a day, L several days.

| # | Item | Size | Alpha | Notes |
|---|------|------|-------|-------|
| 6 | Storage v2 with migrations, old tool-id aliases removed | M | 1 | Versioned schema, one-time migration, backup format 2 |
| 2 | Saved workspaces | M | 1 | Inputs, selects and ticks across the tools you have opened, plus the tool to return to. Not chips or big files |
| 1 | Send to, everywhere | M | 2 (done) | Send to menu in Merge CSV, Workflows and Lists; more outputs to follow |
| 4 | One layout: inputs, options, output; same Copy and Download everywhere | L | 10 (done; CSV builders keep their own Copy and Download buttons) | The change people will notice. Lists, Merge CSV and Workflows first |
| 3 | Command palette | M | 3 (done) | Extend Ctrl K to run actions and find saved items and workspaces |
| 7 | Web Worker for large files | M | 4 (done, Merge CSV) | Merge CSV stacking runs in a worker. Measured at 500k rows: freeze 3.6 s to 0.6 s. Export (about 0.5 s) and counting stay on the page |
| 5 | Density setting, first-run tour, shortcut sheet, accessibility pass | M | 9 (done) | Density, tour, shortcut sheet and axe-checked accessibility pass. A real screen reader test in Edge is still to do |
| 8 | CI running vitest and the smoke test on every push | S | 3 (added, unproven) | `.github/workflows/ci.yml`; not yet run on GitHub |

Chips are restored by workspaces from alpha 2. Other controls that aren't text boxes or chips (for example Merge CSV's loaded files and filters) still need the tools to expose their own state.

Platform: the PWA and a Mac app are optional and are not part of the bar for 2.0.

## Order

1. Alpha 1: storage v2, workspaces.
2. Alpha 2 (done): Send to, chips in workspaces.
3. Alpha 3 (done): command palette, CI. Alpha 4 (done): Merge CSV worker. Alpha 5 (done): layout pass on Lists, Merge CSV and Workflows. Next: the rest of the tools, then density, tour, accessibility.
4. Alpha 4: density, tour, shortcuts, accessibility. Feature freeze.
5. Full regression, real Edge and Firefox pass, store screenshots, 2.0.0.

## To do before 2.0.0

- SQL query builder: add the `arstasks` table as two join entries ("created the account" via `accounts.arsTask`, "granted the entitlement" via `account_entitlements1.arsTask`, key `taskkey`), with pick-lists for `status` and `tasktype`. Needs the real column list from `DESCRIBE arstasks` (Daniel to run it on his tenant).
- Real Edge and Firefox testing (export a backup first), store screenshots.
