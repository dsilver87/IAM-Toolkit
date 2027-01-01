# IAM Toolkit 2.0 roadmap

2.0 ships when **workspaces**, **storage v2** and the **layout and shell redesign** land together. Everything else can arrive in 1.x or 2.x. Staying offline with no credentials is part of the design, so nothing here signs in to a tenant or to Saviynt. The API tester idea is out of 2.0.

Sizes: S is under half a day, M about a day, L several days.

| # | Item | Size | Alpha | Notes |
|---|------|------|-------|-------|
| 6 | Storage v2 with migrations, old tool-id aliases removed | M | 1 | Versioned schema, one-time migration, backup format 2 |
| 2 | Saved workspaces | M | 1 | Inputs, selects and ticks across the tools you have opened, plus the tool to return to. Not chips or big files |
| 1 | Send to, everywhere | M | 2 | Generalise the existing handoff so any output can go to any tool that accepts it |
| 4 | One layout: inputs, options, output; same Copy and Download everywhere | L | 2 to 3 | The change people will notice. Lists, Merge CSV and Workflows first |
| 3 | Command palette | M | 3 | Extend Ctrl K to run actions and find saved items and workspaces |
| 7 | Web Worker for large files | M | 3 | 500k-row Merge CSV exports without freezing the page |
| 5 | Density setting, first-run tour, shortcut sheet, accessibility pass | M | 4 | |
| 8 | CI running vitest and the smoke test on every push | S | any | Independent of the rest |

Chips (Regex, Ignore case and similar) are not restored by workspaces in alpha 1. Tools will need to expose their own state for that (alpha 2).

Platform: the PWA and a Mac app are optional and are not part of the bar for 2.0.

## Order

1. Alpha 1: storage v2, workspaces.
2. Alpha 2: Send to, layout pass on Lists, Merge CSV and Workflows, chips in workspaces.
3. Alpha 3: command palette, Web Worker.
4. Alpha 4: density, tour, shortcuts, accessibility. Feature freeze.
5. Full regression, real Edge and Firefox pass, store screenshots, 2.0.0.
