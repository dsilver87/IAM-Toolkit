// Newest first. Add an entry here for each release.
export const CHANGELOG = [
  { version: "2.0.0", date: "2027-01-02", items: [
    "2.0.0 beta 10. SQL query builder: the arstasks table, joined two ways (the task that created the account, on accounts.arsTask, and the task that granted the entitlement, on account_entitlements1.arsTask), LEFT by default, with all its columns. Status and task type are drop-downs (status 1 open, 3 completed, 8 error; task type 1 add access, 2 remove access, 12 update account), and there is a new example, Accounts with a task in error.",
    "2.0.0 beta 9. Sync folder now keeps one small file for each saved item, workflow, workspace and so on (in an iam-toolkit-sync folder), plus one options file, instead of one big file. Two computers changing different items no longer overwrite each other, and a deleted item's file is kept in a _deleted folder. An existing iam-toolkit-sync.json is read once, converted and renamed iam-toolkit-sync.old.json. Also fixed: an item could look changed on every sync because the browser returns its fields in a different order.",
    "2.0.0 beta 8. SQL query builder: Count rows can count the distinct values of a column (COUNT(DISTINCT u.username) AS total) instead of every joined row, so a user with two accounts is counted once. Import reads it back.",
    "2.0.0 beta 7. SQL query builder: Sort and limit (up to three ORDER BY columns, ascending or descending, and a row limit), Count rows (groups by the selected columns and adds COUNT(*) AS total, which you can sort by), new conditions (text is empty or blank, date is in the next N days and was in the last N days), two new examples, and your saved queries now show in the Ctrl K palette. Import reads all of these back.",
    "2.0.0 beta 6. Consistency pass: JSON Indent, URL Encode as, Base64 Text encoding and the SQL query builder join type are toggles; Fine-tune brackets and NOT are pills instead of checkboxes; Group selected, Clear ticks and Add join use the same compact button size as the buttons beside them; toggles and selects in an output bar or beside pills match the size of their neighbours.",
    "2.0.0 beta 5. Pick-one choices are now toggles and on/off options stay as pills: Base64 or URL, Encode or Decode, JSON Format or Minify, Graph v1.0 or beta, the Graph order direction, and the Lists compare results.",
    "2.0.0 beta 4. Lists: the Output buttons (Use as List A and B, Send to, Download, Copy) are one row and one size, and Format is a two-way toggle instead of two pills.",
    "2.0.0 beta 3. The SQL query builder has join rows. Each joined table is one row with a join type drop-down (INNER or LEFT) and a table drop-down, with the join condition shown beside it. Press Add join for another. Picking a table also joins the tables it needs, and a join that another table needs cannot be removed until that table goes. Start from is a drop-down.",
    "2.0.0 beta 2. The Analytics builder is now the SQL query builder (saved workspaces and your last-used tool carry over). Its table list uses toggle buttons with the join type beside each one instead of tick boxes and a grid, which also fits narrow panels.",
    "2.0.0 beta 1. First beta. Full technical and UX pass with no new features. Narrow panels (about 400 px wide) no longer scroll sideways in Analytics, the CSV tools, Graph query and Cron. Disabled Copy and Save buttons now look disabled. userAccountControl has its Copy button next to the value, like the other tools. Settings and the shortcut sheet use correct heading levels for screen readers. Automated tests no longer fail when the build machine is in a different time zone.",
    "2.0.0 alpha 15. Friction. Theme previews at once in Settings like Density and accent, and Cancel puts the saved one back. Lists scrolls the Output into view after an edit. In Workflows, Send to, Download and Copy are off until there is a result. Rule builders turn Copy and Save off while there are no conditions. The Password generator shows one Copy button when it makes a single password. Time converter results show a copied tick and are keyboard-reachable, and Pin says what it does. The command palette is wider, shows your recent tools first, and no longer wraps tool names.",
    "2.0.0 alpha 14. More consistency. In Lists, Ignore case is a chip like the other options. The Save and backup tab in Settings no longer shows a Save button, and Cancel reads Close there.",
    "2.0.0 alpha 13. Consistency. Merge CSV has one primary action (Save) and its download and copy buttons are now plain like the other tools. Every pill and toggle chip is the same size. The Density choice in Settings is no longer cut off.",
    "2.0.0 alpha 12. Fixes from a UX review. Workspaces no longer save anything from the Password generator or JWT tool, or any read-only result box (existing workspaces are cleaned when loaded). A bad JWT gets a plain message instead of garbled text. Wording corrected: Lists says lists are kept only in a saved workspace, Settings backup mentions workspaces and says density is not included, and the Saved items panel is named as such. Cron moves its format and mode controls into the button row, so there is no empty bar. The Password generator max-symbols box shows its full hint. Add condition in the rule builders puts the cursor in the new attribute box.",
    "2.0.0 alpha 11. Options that change how an output is made are now toggle chips instead of tick boxes, as in Lists: JSON (Sort keys), Diff (Compare as JSON, Ignore whitespace, Ignore case, Show all lines), Base64 / URL, Graph ($count), Password generator (character types), Analytics (Actionable, Distinct), the CSV builders (fill values, only empty cells, UTF-8 BOM, account name) and Merge CSV (Remove duplicates). Long explanations moved into tooltips. Ticks that pick rows or items stay ticks.",
    "2.0.0 alpha 10. Layout pass on the other tools: JSON, Diff, Base64 / URL, JWT payload, Analytics SQL, Graph request URL, Password generator and Cron now use the same output header as Lists and Workflows (Send to, Download, Copy, in that order where they apply). User and Account import CSV outputs gain Send to. Send to can now reach JSON. Copy moved out of the button row at the top of these tools and into the output.",
    "2.0.0 alpha 9. Accessibility pass, checked with axe on every tool in both themes and on Settings, Workspaces, the tour, the palette and the shortcut sheet. Unlabelled selects, inputs and the empty table header now have names, small caption text and the palette descriptions meet contrast, waiting workflow steps are no longer faded, pages declare their language, the tool header and actions are landmarks, the palette results list is named, and reduced-motion is respected. The Merge CSV drop area is named by its visible text.",
    "2.0.0 alpha 8. A short first-run tour (five steps) opens once on a fresh install. Take the tour is in the bottom-left menu and the Ctrl K palette.",
    "2.0.0 alpha 7. Settings: a Density option (Comfortable or Compact). Compact makes buttons, fields and text smaller so more fits on screen. Cancel in Settings puts the saved density back.",
    "2.0.0 alpha 6. Lists: one Output panel. Edits always go to the Output and never change List A or B; From can be List A, List B or the Output so edits chain; Show switches between the edit result, Compare and either list; Format switches Plain list and SQL list; Use as List A or B carries the Output back. Replaces the SQL list and Result panels and the To menu.",
    "2.0.0 alpha 5. Layout pass: outputs now share one header with Send to, Download and Copy in that order (Copy is the filled button) in Lists (SQL list and Result), Workflows (Result) and Merge CSV (Count by, Matching rows, and the values bar). Lists now shows the lists first, then Edit, then the results, and Find and replace is collapsed until you open it or pick a saved one.",
    "2.0.0 alpha 4. Merge CSV: big files are stacked in a background worker, so the page no longer freezes while they load. A 500,000-row, 40 MB file now loads in about 2.4 seconds with a 0.6 second pause, down from 4.2 seconds with a 3.6 second freeze (headless Chrome). Files under 2 MB are read as before.",
    "2.0.0 alpha 3. Command palette: Ctrl K now finds actions (open Settings, save a workspace, switch light or dark, user guide and more) and your saved workspaces and workflows as well as tools. Choosing a workspace opens it; choosing a workflow opens it in Workflows.",
    "2.0.0 alpha 2. Send to: Merge CSV values, the Workflows result and the Lists SQL list now have a Send to menu that puts the text into Lists (A or B), Workflows, Diff (either side), Base64 / URL or JWT. It replaces the separate Send to Lists and Send to Workflows buttons.",
    "Workspaces now also save the state of the on/off chips (Regex, Ignore case, Quote values and the like) for tools you have changed from their defaults.",
    "2.0.0 alpha 1. Workspaces: save what is typed into the tools you have opened, plus the tool you are on, under a name, and open it later. Find it in the Settings menu. Passwords are not saved. Workspaces travel in backups and the sync folder.",
    "Storage v2: saved data now has a version, and older data is upgraded once when the toolkit opens. Backups record their format and an older version refuses a newer backup with a clear message.",
    "Links and bookmarks that use tool names from before 1.0 (for example #saviynt-csv) no longer redirect; the toolkit opens the last tool you used instead.",
  ] },
  { version: "1.4.0", date: "2026-12-31", items: [
    "New tool, Workflows: run pasted text through a saved chain of steps (pick a CSV column, split, extract matches, find and replace, add text before or after, clean up, sort, case, compare with a list, then format as a SQL list or for PowerShell, JSON or KQL). Two starters included; save your own, and export or import them as a file (a clashing name becomes Name (2) and the description notes the import date). Workflows have an optional description. They are also in backups and the sync folder.",
    "Merge CSV: right-click a column heading in Matching rows to copy its values, copy them as a SQL list, or send them to Workflows or Lists. Send to Workflows is also in the values bar.",
    "Lists and Merge CSV: option checkboxes for find and replace (Regex, Ignore case), the SQL list and copying column values are now chips, and the Replace all button sits on the right.",
    "Lists: the Edit bar's Apply to has a Both lists option, for the menus and for find and replace.",
    "Lists: Ignore case is now an On/Off toggle, and \"also split\" is replaced by Split on chips (Comma, Semicolon, Tab, Space, or your own separator). Item counts and the SQL list follow the split.",
    "Workflows: the result now sits under the input, later steps show Waiting for step N, a single-column CSV picks its column automatically, rename/delete/import/export moved into a menu, and the description is a 2-line box. Lists: clearer Ignore case wording, Split on uses the same chips as the rest, and the SQL Split every option has its own line. Merge CSV shows a right-click tip.",
    "Lists: the Edit panel is split into From and To, Quick edits, and Find and replace blocks, with saved find and replace actions in a menu. Split on is now Also split on, on one row, under a List options divider. Settings: the sync section has better spacing, shows the folder name, access and last sync, and explains that browsers never share the full folder path.",
    "Workflows: a plain list with no heading row no longer loses its first value. Pick CSV column has a First row is headings chip, automatic until you click it. Lists: Put result in sends the result of any Edit action to the other list and keeps the original. Settings tabs are grey.",
    "Lists: Sort now has Low to High and High to Low for numbers (and a matching Workflows sort mode). Settings keeps the same height on every tab.",
    "Backups and the sync folder now also keep the User import CSV quick adds, pinned time zones, and the Show examples and Fine-tune brackets switches. The chosen time zone stays on each computer.",
    "Settings: two tabs, General and Save & backup (sync folder, backup, saved items). Headings use the primary accent colour; the section colour is for the sidebar. Sync automatically is an On/Off toggle.",
    "Lists: the Edit bar now sits above the lists, with Sort, Case and Clean up menus. New: Title Case, Sentence case, snake_case, kebab-case, camelCase, PascalCase, UPPER_SNAKE, numeric sort and sort by length.",
    "Lists: new Find and replace on every line of List A or B, with plain text or regex ($1 groups), a live count and example, Undo, and named presets you can save, update, rename and delete (two starters: Text inside ( ) and Text before (). Presets are included in the backup and the sync folder.",
    "Toggles (Grouped/Flat, Cron, Graph, Analytics): the buttons in a toggle are now equal width.",
    "Merge CSV: removed the Include total checkbox (the grouped view already shows each heading's total, and it only changed the copied file); the Count by controls line up.",
    "Merge CSV: the Matching rows table has a search box and a Columns menu to hide columns. Copy and Download use the rows and columns shown.",
    "Sync folder (Chrome and Edge): Settings → Sync folder keeps your saved items, Merge CSV setups, colour pairs, theme, accent colours and Reference tables orders in one file in a folder you choose, so a reinstall or another computer picks them up. It syncs when the toolkit opens and after changes, passes on deletes, keeps the previous file as a safety copy, and never overwrites a file it can't read.",
    "Keyboard shortcuts: press ? for the shortcut sheet. / opens Find a tool, [ and ] move between tools, and Ctrl+Enter (⌘Enter on a Mac) presses a tool's main button, even while typing.",
    "Colour picker: the accent and section colour swatches open a picker with a colour square, hue slider, hex, RGB and HSL fields and an eyedropper, in place of the browser's plain colour box.",
    "Merge CSV and Lists polish: warnings for empty, binary and one-column files; a selection bar with View rows; the files list collapses to a summary; saved setups sit above the column pickers; bigger click targets; arrow keys expand and collapse headings. Lists: the SQL list now sits under the two lists, the comparison appears once List B has content, and Copy belongs to each panel.",
    "Merge CSV: saved setups (columns, sort, view, and optionally filters, duplicate removal and copy-column choice, stored by column name and included in the backup), keep the first or last duplicate, and Send to Lists to put a column straight into List A.",
    "Lists: new SQL list panel that formats List A, List B or the result as a quoted, comma-separated list for an IN (...) clause, with options for quotes, brackets, one value per line and splitting long lists. Merge CSV can copy a column the same way.",
    "New Merge CSV tool (Tools): stacks the parts of a Saviynt export (split at 50,000 lines) into one file, counts the rows by up to three columns such as endpoint and task type (grouped under each endpoint with counts at both levels, sortable by count or A to Z), filters, removes duplicates by a column or whole row, copies a column's values (optionally unique only), and exports the rows behind any count.",
    "Accent colour: a second colour for section headings. Each preset has a matching pair, a custom colour gets one generated, and you can type your own. Pairs can be saved by name (up to 8) and are part of the backup. Buttons, selection, the logo and the toolbar icon stay on the primary colour.",
    "New Analytics builder (Saviynt): builds the SQL for the Analytics Data Analyzer. Start from users, accounts or endpoints. Every other table is optional, shown as a tree, and each join is INNER or LEFT on its own, including entitlements, security systems and manager. The Select columns can be any column in any order (drag to reorder) unless Actionable analytics is on, which locks the username, acctKey, the default action and the start table's name in place. Add Where conditions, save queries and import existing ones.",
    "User import CSV and Account import CSV: fixed the Add a column to fill box showing no suggestions when it was hidden at first (for example when every column already had a fill), so a column added later could not be given a fill.",
    "Accent colour: pick one in Settings (presets or your own) and the buttons, highlights, logo and toolbar icon follow it. It is part of the backup.",
    "Colours like a code editor: the Analytics SQL, JSON, and the CSV outputs (each column has its own colour, like Rainbow CSV).",
    "Entra group members CSV: the output is a coloured preview, with a file list and Download buttons when the list is split into files.",
    "Copy sits next to the output in the Analytics builder, the rule builders and the Graph query builder, filled with the accent colour. Save stays in the top button row.",
    "User guide: a sidebar lists every section and tool, highlights where you are as you read, and filters by name.",
    "Reference tables: the Saviynt / Microsoft switch remembers the table you were last on in each group.",
    "User guide: sections reordered (Reference tables and Saved items now follow the tools), the User import CSV section is split into bullets, and a few details were corrected (Cron time zone, backup contents, Find a tool and the Saved items panel).",
  ] },
  { version: "1.3.0", date: "2026-12-16", items: [
    "Reference tables: Custom properties is now a built-in table (Saviynt tab), so there is no checkbox to find. A custom properties table you made in 1.2.0 is moved into it automatically.",
    "New Microsoft tab with an Extension attributes table: name extensionAttribute1–15 and the label is shown next to the attribute in the Entra user and device rule builders.",
    "Reference tables: a column can take its values from another table. Typing in it suggests that table's values, and a value that isn't in it is flagged.",
    "Reference tables: entries that share a key are marked, with a note above the table, and adding or saving one tells you which entry already uses the key.",
    "Reference tables: columns in the New table / Edit table form are reordered by dragging their grip (Alt+↑/↓ on the grip with the keyboard), like the rows.",
    "Settings: Saved items is grouped into Saviynt, Microsoft and Reference tables, each with a total and a Clear, and opens out to its types (with an Open link to each tool). Reference tables now covers custom properties and extension attributes.",
    "Reference tables: the Saviynt / Microsoft switch (same style as the Settings On/Off) and Search all are in the toolbar bar, like the other pages.",
    "Reference tables: Export downloads a table as a CSV file that Import reads back.",
  ] },
  { version: "1.2.0", date: "2026-12-15", items: [
    "Reference tables: build your own tables (+ New table). Name it, choose the Saviynt attributes it belongs to, and its values are suggested wherever one of those is a column or condition: User import CSV cells and fill boxes, Account import CSV, and the Saviynt rule builder's value box. Employee types is a built-in table bound to employeeType.",
    "Suggestion lists no longer close when you scroll them with the mouse wheel or press their scrollbar.",
    "Reference tables: filter endpoints by tag from a Filter button, and the Settings menu entry is now Reference tables.",
    "Consistency pass: Clear column (⌫ in a CSV table header) empties one column's values, with Undo, in User import CSV and Account import CSV. Clear is on Base64 / URL, Diff and JSON, and Clear all is on the Graph batch builder, to match the other tools. Undo after Edit on a saved set or template now also leaves edit mode. The file name box is wider. The plus buttons use the same + everywhere, and the Entra group members download button just says Download. Backups include the Reference tables dropdown orders. In the Saviynt rule builder, in and not in boxes now suggest from your Reference tables too: it suggests for the item you are typing after the last comma and leaves out ones already in the list.",
    "Reference tables page (Settings menu, or Find a tool): your own tables of Saviynt endpoints (endpoint name, key, system name, tags, note) and employee types (name and note only), plus tables you create yourself (+ New table) with your own columns, tags, Filter, Add and Import. Custom property labels are an option on a custom table. A table's own headings work as an import header, and skipped import rows are listed with the reason. Each table has a Dropdown order menu: as listed (drag rows by the grip, or Alt+↑/↓ on it) or A–Z. Sorting a column, Tags included, only changes the view, and the dropdown keeps its own order. Sort by any column, filter endpoints by tag, hide the add bar once the list is built, import (paste comma or tab text) and search; click a name or key to copy. Endpoint names are suggested with their key in Account import CSV, a typed key finds its name, and Manage endpoints… opens the table. Custom property labels show next to customproperty65 and similar in column suggestions. Backups include them.",
    "Saved items rows are the same in every tool: grip, expand arrow and name on one row, with Load (Insert for snippets), Edit, Copy and ✕. Double-click a name to rename it. Rows expand in place.",
    "Edit on a template or column set loads it into the builder with an Editing bar: Update overwrites it, Save as new… keeps the original, Cancel leaves.",
    "Account import CSV now matches User import CSV: file name and Download in the toolbar, Copy CSV in the output header, a Column fill panel with a dashed add box, and Checks as a badge in the Rows header.",
    "Settings: rows with a title, description and On/Off switch.",
    "User import CSV: new Column fill panel under the columns. Give a column a value and new rows start with it; Apply to rows fills the rows already there (optionally only empty cells). It replaces the old Fill column bar. Paste usernames into the username box in the same panel. Each box has an Insert menu: dates with d, m and y steps ({today+60d}, {today+2m}, {today-1y}), another column's value, a typed value such as {ticket} (asked for once, at the top), and your own saved items. Save... keeps the columns as a column set, or with Include fill values ticked as a template. Existing saved sets are unchanged.",
    "Insert menu: a long text typed into New value is no longer cut off at 30 characters. It is kept, with a note that a name is a short word and a whole message belongs in Save this box as an item.",
    "User import CSV layout: Column fill is its own panel and lists only columns that have a fill (add more from the dashed + Add a column to fill box, remove with ✕). Quick adds sit under the Add a column box. The Copy CSV button sits in the CSV output header, and the file name is joined to the Download button. Checks are a badge in the Rows header that opens by itself when there are warnings or problems. A Preview link replaces the long \"A new row gets\" line. The Insert menu shows four date chips (Today, +30d, +60d, +90d) and a custom date builder that is always open, with no sideways scroll. Snippets in the Insert menu only insert; edit or delete them in Saved items.",
    "Side panels are all titled Saved items (no count), replacing My rules, My queries, My batches and My sets and templates. In User import CSV it has Templates, Column sets and My snippets sections. Saved fill items are now called snippets (Insert menu, side panel, Settings), and can be dragged into a new order like the sets.",
    "Account import CSV: Save… stores the current column list, and the new Saved items panel lists those column sets to Load, Copy or delete. Backups include them.",
    "Typed values (like {ticket}) are listed one per line in the Enter once box, each with the columns that use it.",
    "A fill value that uses another column ({enddate}) is now held back, with a note, until that column has a fill value, the same as a typed value that is still empty.",
    "Side panel: renamed to My sets and templates. The list has Templates, Column sets and My items headings, each with a count. A new My items section lists your saved fill items, and each item can be edited (name and text) there or with the pencil in the Insert menu.",
    "Loading a set or template, or pressing Clear columns, empties the typed values (such as the ticket number) so an old value can't carry over.",
    "Backups now keep the names of saved sets, which were being dropped, and include saved fill items.",
    "The \"no row has a username\" warning stays quiet while rows hold only fill values. Long values in the rows grid get a wider column and a tooltip.",
    "Pasting a header row (username,enddate,comments...) into the Add a column box adds each name as its own column. Only Saviynt attributes are added, each once, and names already in the table are skipped; anything not recognised is reported and left in the box."] },
  { version: "1.1.3", date: "2026-12-15", items: [
    "Settings: Clear all now sits under the Saved items rows (in red), instead of inside the Backup box."] },
  { version: "1.1.2", date: "2026-12-15", items: [
    "Column and attribute search is fixed. Typing customproperty65 (or just 65) now lists only customproperty65, not customproperty6 and 60-64. Matching ignores case, spaces and underscores, and the best match is highlighted so Enter adds it. Applies to User import CSV and the Saviynt and Entra rule builders. In the User import CSV column boxes, Esc clears what you typed."] },
  { version: "1.1.1", date: "2026-12-14", items: [
    "Account import CSV now matches a working Saviynt file: ENDPOINT NAME and CUSTOM PROPERTY1 headers, USER NAME optional, and entitlement type columns (Groups, Roles...) you name yourself. Any unrecognised header on import is kept as an entitlement type column."] },
  { version: "1.1.0", date: "2026-12-14", items: [
    "New tool: Account import CSV (Saviynt section). Builds the Upload Account file with USER NAME, ACCOUNT NAME, ENDPOINT, STATUS and the optional owner, operation, entitlement type and custom property columns, with checks and drop-downs for the values Saviynt accepts.",
    "CSV downloads now have a File name box. Leave it blank to use the generated name; names you type are cleaned up and given .csv. Applies to User import CSV, Entra group members CSV and Account import CSV."] },
  { version: "1.0.1", date: "2026-12-07", items: [
    "Now works in Firefox: the toolbar button opens or focuses the toolkit tab there too.",
    "Settings page no longer assigns markup with innerHTML (no change in behaviour)."] },
  { version: "1.0.0", date: "2026-12-03", items: [
    "First public release. Includes the Saviynt rule builder and user import CSV, Entra rule builders, Graph query and batch builders, decoders, time tools and list, diff and JSON utilities.",
    "Everything runs locally: no network access, no host permissions, nothing collected.",
    "Slightly darker secondary text in light mode for easier reading.",
    "Now released under the MIT licence."] },
  { version: "0.42.1", date: "2026-12-03", items: [
    "User import CSV: the downloaded filename no longer contains brackets or spaces (Saviynt rejects them), e.g. users (1).csv now downloads as users-1-updated.csv."] },
  { version: "0.42.0", date: "2026-12-03", items: [
    "Rule builders (Saviynt, Entra user and device): new Clear all button removes every condition in one go. Undo restores them."] },
  { version: "0.41.2", date: "2026-12-01", items: [
    "Fixed the Base64 / URL, JSON and Lists option rows, which picked up the new toggle border in 0.41.1. The toggle class is now segmented in shared.css."] },
  { version: "0.41.1", date: "2026-11-28", items: [
    "The segmented toggle (Cron, Time, Graph query, group CSV) now lives in shared.css so other extensions can use the same one. It looks the same, with a subtle hover and the shared selected-text colour."] },
  { version: "0.41.0", date: "2026-11-26", items: [
    "More of the look now comes from shared.css, used by both extensions: the Settings menu, the update dot, Settings cards and rows, dialogs, hint text, section labels, the keyboard-shortcut badge, checkbox colours, focus rings and the success, error and warning colours.",
    "Hint text is 12px (was 11px)."] },
  { version: "0.40.4", date: "2026-11-26", items: [
    "Text boxes, dropdowns and toggles follow the shared sizes from shared.css: 31px / 13px as standard and 26px / 12px in dense areas, matching the buttons.",
    "Settings: the Theme dropdown is the standard height."] },
  { version: "0.40.3", date: "2026-11-26", items: [
    "What's new in the Settings menu shows the same blue dot as the gear when there is an update, and both clear once you open it."] },
  { version: "0.40.2", date: "2026-11-26", items: [
    "Group header: even 6px spacing above the header, between it and the first condition, and below the last condition (the header used to touch the top edge)."] },
  { version: "0.40.1", date: "2026-11-26", items: [
    "Group header: the fold and move buttons are square again and sit on one centre line with the label and Ungroup."] },
  { version: "0.40.0", date: "2026-11-26", items: [
    "Buttons follow the shared standard from shared.css: 31px tall, 13px text, 6px corners and a filled look. Dense areas (condition rows, the side panel, saved lists, CSV columns) keep a compact 26px / 12px size.",
    "Button text now uses the same system font as everything else (it was Arial)."] },
  { version: "0.39.3", date: "2026-11-26", items: [
    "Sidebar brand: logo 32px and name 16px."] },
  { version: "0.39.2", date: "2026-11-26", items: [
    "Sidebar footer: the Settings label uses the same font as Runbook Recorder, and the collapse icon has the same rounded shape."] },
  { version: "0.39.1", date: "2026-11-26", items: [
    "The update dot now sits on the Settings gear, as in Runbook Recorder."] },
  { version: "0.39.0", date: "2026-11-26", items: [
    "Colours and sizes now come from shared.css, the same file Runbook Recorder uses. Dark theme is Runbook Recorder's slate palette; light theme follows it too.",
    "Title bar is 56px and the actions row 44px, matching Runbook Recorder so the divider lines line up."] },
  { version: "0.38.4", date: "2026-11-26", items: [
    "Sidebar now matches Runbook Recorder: 240px wide, 13px rows with a 3px active bar, 18px Settings and collapse icons, rounder Settings menu, and the version shown without a leading v."] },
  { version: "0.38.3", date: "2026-11-26", items: [
    "Find a tool shows ⌘ K on a Mac and Ctrl K elsewhere."] },
  { version: "0.38.2", date: "2026-11-26", items: [
    "Settings: removed the divider line above Cancel and Save."] },
  { version: "0.38.1", date: "2026-11-26", items: [
    "Dark theme now uses the Runbook Recorder palette: charcoal-blue surfaces, softer borders and a lighter sky-blue accent."] },
  { version: "0.38.0", date: "2026-11-26", items: [
    "Graph batch builder: Repeat for a list… turns one request into many. Put {id} in the URL (and body), paste object IDs or UPNs one per line, then Add to or Replace the requests.",
    "Lists over 20 are split into batches of 20, each with its own Copy button. Blank lines and duplicates are dropped, and a warning shows if {id} is missing."] },
  { version: "0.37.0", date: "2026-11-25", items: [
    "Graph batch builder: Examples in the side panel (user, manager and groups; last sign-in; disable a user; disable then revoke sessions; add a member to a group).",
    "Graph batch builder: the first request starts blank (instead of /me) and blank requests are left out of the output, with ids and after #n renumbered.",
    "Graph batch builder: the URL box suggests common paths (users, groups, devices, sign-ins and so on).",
    "Graph batch builder: Import existing batch… pastes a $batch JSON body into the builder."] },
  { version: "0.36.9", date: "2026-11-25", items: [
    "All tools now fill the width of the window (the 1100px limit is gone), not only the ones with a side panel."] },
  { version: "0.36.8", date: "2026-11-25", items: [
    "Tools with a side panel now fill the width whether the panel is open or closed, so closing it no longer leaves a wide empty strip on the right."] },
  { version: "0.36.7", date: "2026-11-25", items: [
    "Settings: the Appearance card now has the same space at the bottom as the other cards."] },
  { version: "0.36.6", date: "2026-11-25", items: [
    "Settings: the gap under the last saved-items row now matches the other cards."] },
  { version: "0.36.5", date: "2026-11-25", items: [
    "Collapsed condition groups: the header row is now vertically centred in its bar (it had more space below than above)."] },
  { version: "0.36.4", date: "2026-11-25", items: [
    "Settings redesigned to match the rest of the app: sidebar-style section labels, each section in its own card, saved-item counts on the right of each row, and Backup (Export, Import, Clear all saved items) as its own section."] },
  { version: "0.36.3", date: "2026-11-25", items: [
    "Side panel: the tool content no longer shifts sideways when a scrollbar appears. The spacing is fixed, and the scrollbar is thinner."] },
  { version: "0.36.2", date: "2026-11-25", items: [
    "Side panel spacing is now even whether or not the page has a scrollbar: the gap on the right matches the left when there is no scrollbar, and the scrollbar gets air on both sides when there is one."] },
  { version: "0.36.1", date: "2026-11-25", items: [
    "Side panel: when the tool page has a scrollbar, it no longer sits flush against the panel edge. There is now space on both sides of it."] },
  { version: "0.36.0", date: "2026-11-25", items: [
    "Sidebar is a little wider (204px) so Entra group members CSV is no longer cut off when the sidebar has a scrollbar."] },
  { version: "0.35.9", date: "2026-11-25", items: [
    "Fixed the Entra examples: text conditions such as Department is Library or IT loaded as department -eq true. They now load with the right text values. Replaced the Graph example Created since a date, which would have produced a filter Graph rejects, with Job title contains."] },
  { version: "0.35.8", date: "2026-11-25", items: [
    "With the side panel docked, tool content now fills the space up to the panel (same gap as on the left), instead of stopping at a fixed width."] },
  { version: "0.35.7", date: "2026-11-25", items: [
    "Renamed two more tools so the names follow one pattern: Rule builder (Saviynt) is now Saviynt rule builder, and Group members CSV is now Entra group members CSV. Old links still work."] },
  { version: "0.35.6", date: "2026-11-24", items: [
    "Renamed two tools: Saviynt CSV is now User import CSV, and Password is now Password generator. Old links and your last-used tool still work."] },
  { version: "0.35.5", date: "2026-11-24", items: [
    "The gap between the tool content and the side panel is now the same as the gap on the left, whatever the scrollbar width."] },
  { version: "0.35.4", date: "2026-11-24", items: [
    "Side panel: saved item names now show in full, with Load, Copy and delete on a line underneath. When the panel is docked, the tool content can grow wider (up to 1500px) instead of stopping at 1100px."] },
  { version: "0.35.3", date: "2026-11-24", items: [
    "Settings has a new Show examples in the side panel option (on by default). Turn it off and the Examples section disappears from every tool's panel. The note at the bottom of Examples has a link straight to Settings."] },
  { version: "0.35.2", date: "2026-11-24", items: [
    "Sidebar sections can be folded: click a heading (SAVIYNT, MICROSOFT and so on). A folded section shows its tool count and a dimmed title. The section holding the open tool stays open, Ctrl+K or a link unfolds the section it lands in, and your choice is remembered."] },
  { version: "0.35.1", date: "2026-11-24", items: [
    "Rail: one list instead of two tabs. It is titled per tool (My rules, My queries, My batches, My column sets), and the built-in snippets are now an Examples section underneath (open while you have nothing saved, collapsed after). The top-right button shows the same name and count."] },
  { version: "0.35.0", date: "2026-11-24", items: [
    "New right-hand rail with a Saved tab and a Snippets tab, on the Saviynt and Entra rule builders, the Graph query and batch builders, and Saviynt CSV. It opens by itself on wide windows (about 1500px and up); on narrower ones use the Saved & snippets button at the top right.",
    "Saved items moved into the rail (search, drag to reorder, Load, Copy, delete). Saved Saviynt CSV column sets can now be loaded from there too.",
    "Snippets are built-in starting points (for example Active staff, Ending within 30 days, Enabled members, a New starter column set). Load, Copy, or Save a copy to your Saved items."] },
  { version: "0.34.0", date: "2026-11-24", items: [
    "Consistency pass: every button, including the arrow and undo buttons, is now the same height, and the copy action is always a button called Copy at the right of the button row (with a hover tip saying what it copies).",
    "Copy, Save and similar confirmations now appear in the row's status area on every tool (Rule builders, Graph builders, Lists, Base64 / URL, Diff, JSON, Password, Cron, JWT, userAccountControl). Copy buttons next to individual results still change to Copied."] },
  { version: "0.33.0", date: "2026-11-24", items: [
    "Group members CSV and Saviynt CSV: messages about what just happened (cleared, loaded a column set, added users, filled a column, copied, errors) now appear in one place in the middle of the button row, with an Undo where there is one. They fade after a few seconds, except errors and anything you can undo. The longer import note with the date-order choice stays under the table."] },
  { version: "0.32.0", date: "2026-11-24", items: [
    "Graph query builder: $filter conditions now work like the rule builders: tick rows and Group selected, group boxes you can fold, drag and drop, mixed AND / OR warnings, and one line per condition."] },
  { version: "0.31.0", date: "2026-11-24", items: [
    "Ctrl+K (or Find a tool at the top of the sidebar) opens a quick switcher: type part of a tool's name or description, use the arrows and Enter."] },
  { version: "0.30.0", date: "2026-11-24", items: [
    "Rule builders (Saviynt, Entra user and device) and the Graph builders: each condition is now one line, so longer rules fit on screen with the generated rule visible. Narrow windows wrap a condition back onto two lines.",
    "Every tool now has the button row under its title: Graph builders (undo / redo, Save, Copy), Lists (Undo last, Clear both, Copy result), Base64 / URL (Swap, Copy), Diff (Swap, Copy diff), JSON (Use as input, Copy), Password (Regenerate, Copy), Cron (Copy expression), Time converter (This computer, Pin), JWT (Clear, Copy payload), userAccountControl (Clear flags, Copy value), GUID and SID (Clear).",
    "Lists: Clear both can now be undone."] },
  { version: "0.29.0", date: "2026-11-24", items: [
    "Rule builders (Saviynt and Entra): Import, Undo / Redo, Save and Copy moved to the button row under the title. Add condition stays with the conditions.",
    "Saviynt CSV: Import CSV, Clear rows, Copy and Download moved to the button row; the saved column set list moved into the Columns panel; Checks shrinks to one line when there are no problems."] },
  { version: "0.28.0", date: "2026-11-24", items: [
    "New layout: a sidebar lists every tool (with icons) under Saviynt, Microsoft, Decoders, Time and Tools, replacing the tab and pill rows. Each tool has a title, a one-line description and its own button row, and only the page below scrolls.",
    "The sidebar collapses to icons (button at the bottom, or automatically on a narrow window). Settings, guide, What's new and About moved to the bottom of the sidebar.",
    "Each tool has its own address, and the toolkit reopens on the last tool you used. Saviynt CSV and Graph batch use the full window width; other pages stay at a comfortable reading width.",
    "Group members CSV: its buttons moved to the button row, checks sit under the list with a Remove invalid button, and Split is under File options."] },
  { version: "0.27.2", date: "2026-11-24", items: [
    "Group members CSV: the Add / Remove switch now sits next to the group name, with a live preview of the file name it produces."] },
  { version: "0.27.1", date: "2026-11-24", items: [
    "Group members CSV: drag a file onto the page to add its members, Clear and file imports now have an Undo, UTF-16 files (Excel's Unicode Text) read correctly, and with no group name the download takes the imported file's name."] },
  { version: "0.27.0", date: "2026-11-24", items: [
    "New Microsoft pill: Group members CSV. Paste or import UPNs / object IDs and download the CSV for Entra's Bulk operations (Import or Remove members), with duplicate removal, validation, an optional group name for the file name, and optional splitting into several files."] },
  { version: "0.26.6", date: "2026-11-24", items: [
    "Saviynt CSV: while the quick-add editor is open, the Edit quick adds button becomes a plain \"Editing quick adds\" label so the row doesn't shift."] },
  { version: "0.26.5", date: "2026-11-23", items: [
    "Saviynt CSV: Edit quick adds only opens the editor and hides while it's open; Done (or Escape) closes it."] },
  { version: "0.26.4", date: "2026-11-23", items: [
    "Saviynt CSV: the Add column box in the quick-add editor now matches the height of the column chips."] },
  { version: "0.26.3", date: "2026-11-23", items: [
    "Saviynt CSV: removed the left/right arrows from column chips (main list and quick-add groups). Drag the grip, or press Alt+← / Alt+→ with the chip's ✕ focused."] },
  { version: "0.26.2", date: "2026-11-23", items: [
    "Saviynt CSV: columns inside a quick-add group can be reordered with the arrows or by dragging, like the main column list."] },
  { version: "0.26.1", date: "2026-11-23", items: [
    "Saviynt CSV: every button and menu on the page is now the same height.",
    "Saviynt CSV: Edit quick adds moved to the right of the + buttons.",
    "Saviynt CSV: quick-add groups are built by picking columns from the Saviynt attribute list; typed names that aren't on the list are rejected."] },
  { version: "0.26.0", date: "2026-11-23", items: [
    "Saviynt CSV: the + Identity / + Dates / + Job buttons are now editable. Use Edit quick adds under the columns to rename them, change their columns, reorder, delete or add your own (Reset defaults restores the originals).",
    "Saviynt CSV: the saved column sets list no longer has a Load button; use the menu at the top. Loading a set now has an Undo."] },
  { version: "0.25.12", date: "2026-11-23", items: [
    "Saved lists: the expanded text now lines up with the item's name."] },
  { version: "0.25.11", date: "2026-11-23", items: [
    "Saved lists (column sets, rules and queries) now show just the name, with an arrow to expand the full text. Unnamed items show their text on one line.",
    "Drag the grip at the left of a saved item to reorder the list."] },
  { version: "0.25.10", date: "2026-11-23", items: [
    "Saviynt CSV: Clear columns removes every column in one go, with an Undo.",
    "Saviynt CSV: Save column set now asks for a name (for example New Starter). The name shows in the Load a saved column set menu and in the saved list."] },
  { version: "0.25.9", date: "2026-11-23", items: [
    "Saviynt CSV layout: Import CSV… moves to a bar at the top of the page, with a Load a saved column set menu beside it.",
    "Saviynt CSV labels: Paste usernames… is now Add usernames… (in the Rows panel, beside Add row), Save set is Save column set, and Set column … to … is Fill column … with … / only empty cells.",
    "Saviynt CSV: line endings and the UTF-8 BOM option are tucked under File options in the output panel, and the note under the rows is shorter."] },
  { version: "0.25.8", date: "2026-11-23", items: [
    "Saviynt CSV: a chosen or dropped file now imports straight away when the table is empty. When the table already has rows, the file waits in the import box and you choose Replace columns and rows or the new Add rows (matched by column name; new columns are added).",
    "Saviynt CSV: a note under the Rows heading says what was loaded, with Undo import.",
    "Saviynt CSV: slash dates are read as mm/dd/yyyy. If some could also be dd/mm/yyyy (for example 01/09/2026) the note warns you and offers Read dates as dd/mm/yyyy instead.",
    "Saviynt CSV: dates in files with capitalised headers (ENDDATE) and unpadded dates (1/9/2026) are now converted too; before, they were left as typed.",
    "Saviynt CSV: the download is named after the imported file, for example users-updated.csv."] },
  { version: "0.25.7", date: "2026-11-23", items: [
    "Saviynt CSV: dragging a file over the page shows a \"Drop CSV here\" area across the columns and rows, and dropping it opens the import box with the file loaded, so you no longer have to open the box first. A file dropped on the CSV page can no longer navigate Edge away."] },
  { version: "0.25.6", date: "2026-11-23", items: [
    "Attribute and property boxes (rule builders, Graph filters) have a ✕ to clear them, shown on hover or while the box is focused and holds a value."] },
  { version: "0.25.5", date: "2026-11-23", items: [
    "Attribute, property and time zone boxes with a suggestion list now offer the whole list when you click into them. Before, a box that already held a value only suggested matching entries, so you had to delete the value first. The current value shows greyed out while you choose, and comes back if you leave without picking or typing. To clear a box, click in and press Backspace."] },
  { version: "0.25.4", date: "2026-11-23", items: [
    "Graph query builder: the Readable / Encoded button is now a \"Show as\" switch with both options visible and the active one highlighted, and the note under the URL says which form Copy and Save use."] },
  { version: "0.25.3", date: "2026-11-23", items: [
    "Saviynt CSV: Import CSV… now has a Choose file… button, and you can drop a .csv or .txt file onto the box. The file is loaded into the box so you can check it before pressing Replace columns and rows. UTF-8 (with or without a BOM) and UTF-16 files are read, up to 5 MB."] },
  { version: "0.25.2", date: "2026-11-23", items: [
    "AND / OR in the generated rule are now bold, so the structure is easier to scan.",
    "Where AND and OR are mixed at the same level without brackets, those connectors turn red with a wavy underline: only the odd one out (the less common connector at that level; an even split flags both), and its AND/OR dropdown in the builder is outlined in red. The same applies to the Graph query builder (bold and/or in the URL, odd connector flagged, warning under the filter list). The warning appears on the group (outlined in red) or at the top of the list, whichever level has the mix, instead of under the query. It does not claim an evaluation order."] },
  { version: "0.25.1", date: "2026-11-23", items: [
    "Fixed: a group dragged into another group could not be dragged back out. Every open group now has a dashed \"drop after this group\" strip below it (shown while dragging).",
    "Dashed strips now mark the start of a group and the spot before it as well as the end and after it. Group brackets in the generated rule now use their own colours (amber, purple, green, pink by depth), so cyan stays for ordinary condition brackets."] },
  { version: "0.25.0", date: "2026-11-23", items: [
    "Groups in the rule builders can be folded (click the arrow in the group header) and moved as a block with the header's drag handle or its up/down buttons.",
    "Drop a row on a group's header to make it the first member, or on the dashed strip at the bottom of the group (shown while dragging) to make it the last. Dropping next to a group's first or last row lands outside the group.",
    "Arrows and Alt+arrows now step across one group boundary at a time: past a row, into the first or last place of a neighbouring group, or out of the row's own group.",
    "Undo and redo (buttons, Ctrl+Z / Ctrl+Y) in the rule builders, Graph filters and Graph batch.",
    "Fix brackets button next to the unbalanced-brackets warning."] },
  { version: "0.24.3", date: "2026-11-23", items: [
    "Drag and drop reordering with a ⠿ handle on rule conditions (Saviynt, Entra user, Entra device), Graph filters, Graph batch requests and CSV columns.",
    "Keyboard: the move buttons keep focus after a move; Alt+Up/Down (Alt+Left/Right for CSV columns) moves the row you are in.",
    "Fixed: Graph batch \"after #N\" now follows the same request when requests are moved, inserted or deleted (it used to point at whatever ended up in that position).",
    "Toolbar icon shows NEW after an update until you open What's new. Alt+Shift+Y opens or focuses the toolkit (change it at edge://extensions/shortcuts).",
    "Moving a condition (drag, arrows or Alt+arrows) behaves like it looks: dragging a row out of a group to the bottom takes it out of the group (the group shrinks, the rows around it stay put), and the row takes on the AND/OR used at its new level. Dropping between two rows of a group puts it in the group; a group that wraps only the moved row moves with it.",
    "Guide: Saviynt GUI-rule import with grouped OR blocks confirmed."] },
  { version: "0.24.2", date: "2026-11-23", items: [
    "About box restyled to match Runbook Recorder: larger icon, version and updated date under the title, one short paragraph per line."] },
  { version: "0.24.1", date: "2026-11-23", items: [
    "Cron: each of the next runs now also shows the same moment in this computer's zone, UTC and any zones pinned in Time converter, so you can see when a job in another zone fires for you."] },
  { version: "0.24.0", date: "2026-11-23", items: [
    "Time zones: the Time converter has a searchable picker with every IANA zone, defaulting to your computer's zone and remembered. Results show the zone abbreviation and offset, plus UTC and ISO. Pin extra zones to see them side by side.",
    "Date to Unix timestamp / FileTime reads your date in the selected zone and flags times that daylight saving skips or repeats.",
    "Cron: Next 5 runs use the same zone (Quartz and Unix), including daylight saving.",
    "Drafts: rule builders, Graph query and Graph batch builders restore your in-progress work when you reopen the toolkit.",
    "Try an example chips on GUID, SID, JWT and Base64/URL; Graph batch opens with one request row.",
    "Visible keyboard focus on buttons, pills and toggles.",
    "Dev tooling: dev/release.sh, dev/smoke.py (UI smoke test), .gitignore."] },
  { version: "0.23.2", date: "2026-11-23", items: [
    "Cron: switching from Parser to GUI Builder now loads the expression into the builder (Quartz and Unix, including macros like @daily). Invalid expressions stay in Parser with the reason shown.",
    "New Custom option on every field and on the Quartz Days control for tokens the pickers can't show, such as 1-5,20 or JAN-MAR,JUN.",
    "Names and numbers may be normalised when loaded (MON-FRI becomes 2-6) but the schedule is unchanged."] },
  { version: "0.23.1", date: "2026-11-23", items: [
    "Cron tab tidied up: Format and the GUI Builder / Parser switch share one line, each field is a single row, and Resolved values is a compact list.",
    "Quartz builder: one Days control replaces separate day-of-month and day-of-week fields (every day, on dates, or on weekdays, including L, LW, nW, Nth weekday and last weekday). The unused field is written as ? for you.",
    "The expression header now spells out the field names."] },
  { version: "0.23.0", date: "2026-11-23", items: [
    "The toolkit now always opens in a full tab. The side panel, the ⤢ / ◧ header button and the opening-mode setting are gone, and the sidePanel permission with them.",
    "Clicking the toolbar icon again focuses the open tab instead of opening a second one. Backups made earlier still import; the old opening-mode value is ignored."] },
  { version: "0.22.0", date: "2026-11-23", items: [
    "New Entra device rule builder (Microsoft tab) for dynamic device groups, using the device attributes from Microsoft's documentation, including devicePhysicalIds for Autopilot, deviceOwnership, deviceTrustType, isRooted and extensionAttribute1–15.",
    "The existing builder is now called Entra user rule builder. A rule can't mix users and devices, so importing the wrong kind is refused with a pointer to the right builder.",
    "Saved device rules are kept separately and are included in Settings and in backup / restore. Older backups still import."] },
  { version: "0.21.0", date: "2026-11-23", items: [
    "Settings: Export backup / Import backup for saved items, theme and opening mode. Import adds what's missing and never deletes.",
    "Saviynt CSV: a fresh table no longer shows warnings or a stray blank line. Empty rows are marked Empty and left out of the file.",
    "Icon buttons and unlabelled fields now have accessible names, and the active tab is marked for screen readers.",
    "Guide: new Backup and restore, Privacy (permissions) and Things to confirm sections. Updated the extension description and README."] },
  { version: "0.20.1", date: "2026-11-23", items: [
    "Entra rule builder: each condition is now two lines like Saviynt's. NOT, any/all and the type tag moved up beside the attribute name, and the value sits next to the operator."] },
  { version: "0.20.0", date: "2026-11-23", items: [
    "Saviynt and Entra rule builders: brackets are now visible. Conditions inside a group sit in a coloured, indented box (one colour per nesting level) with an Ungroup button.",
    "Tick two or more adjacent conditions and press Group selected to bracket them; the button explains why if it can't (not adjacent, would cross another group). The ( / ) counters are tucked behind Fine-tune brackets.",
    "The generated rule colours each matching bracket pair to match its group; a bracket with no partner shows red, with a marker on the row. Copy and Save still give plain text.",
    "Deleting a condition no longer leaves stray brackets behind."] },
  { version: "0.19.2", date: "2026-11-23", items: [
    "Entra rule builder: new Efficiency tips under the generated rule, based on Microsoft's guidance on simpler rules. It flags -match and -contains, repeated -eq/-or (combine into -in) and -ne/-and (combine into -notIn), and redundant overlapping conditions.",
    "One-click Rewrite / Combine / Remove buttons appear only when the change can't alter which users the rule selects. Tips also appear after Import existing rule."] },
  { version: "0.19.1", date: "2026-11-23", items: [
    "Entra rule builder, checked against Microsoft's dynamic membership syntax page: added -endsWith / -notEndsWith, a null option (-eq null / -ne null), and a NOT tick that writes -not ( ).",
    "otherMails and proxyAddresses now use the required -any / -all (_ …) form; added memberOf (group object IDs) and assignedPlans (servicePlanId or service, optional capabilityStatus).",
    "employeeHireDate: pick a date (yyyy-mm-dd) or system.now plus days.",
    "Double and single quotes inside values are escaped the way Microsoft documents (backtick and doubled).",
    "Import existing rule understands all of the above."] },
  { version: "0.19.0", date: "2026-11-23", items: [
    "The Identity tab is now called Decoders, and Encode/Decode moved into it from Tools as Base64 / URL. Decoders: GUID / ImmutableId, SID, userAccountControl, JWT, Base64 / URL. Tools: Lists, Diff, JSON, Password.",
    "Your last-used tab carries over."] },
  { version: "0.18.3", date: "2026-11-23", items: [
    "Fixed the What's new page showing only the header (a formatting error in the 0.17.0 change-log entry stopped the whole list loading)."] },
  { version: "0.18.2", date: "2026-11-22", items: [
    "Saviynt CSV: pasting a block from Excel into the first cell (or an empty grid) now notices when the first row looks like column headers and asks whether to use it as the columns or paste it as data.",
    "Saviynt CSV: unrecognised column names are now flagged as warnings. Close matches get a one-click Rename (for example First Name → firstname, Email Address → email); capitalisation-only mismatches are fixed automatically on import."] },
  { version: "0.18.1", date: "2026-11-22", items: [
    "Saviynt CSV: Set column — fill one column with the same value on every row, or only the empty cells (for example employeeType or an end date for a whole batch).",
    "Saviynt CSV: Paste usernames — start a file from a list of usernames, one per line; duplicates are skipped and a username column is added if needed."] },
  { version: "0.18.0", date: "2026-11-22", items: [
    "Tabs reorganised: a Saviynt tab (Rule builder, CSV) and a Microsoft tab (Entra rule builder, Graph query builder, Graph batch builder). The Saviynt CSV tool moved here from Tools.",
    "Saviynt CSV: type dates as yyyy-mm-dd; the file is written with mm/dd/yyyy, which is what Saviynt expects. Importing a CSV converts mm/dd/yyyy back to yyyy-mm-dd for editing.",
    "Your last-used tab and pill are carried over from the old layout."] },
  { version: "0.17.0", date: "2026-11-22", items: [
    "New Saviynt CSV tool (Tools tab): build user import files with the rule-builder attribute names. Pick columns, edit rows in a grid, paste from Excel, import an existing CSV, then Copy or Download.",
    "Each row shows \"Update / create\" (has a username: updates that user, or creates it with that username if it doesn't exist) or \"Create new\" (no username), with checks for duplicate usernames, no usernames at all, date format, stray spaces, attribute-name case and encrypted/hashed columns.",
    "Column sets can be saved and loaded; Settings can clear them."] },
  { version: "0.16.0", date: "2026-11-22", items: [
    "New Tools tab with four tools: Lists (compare two lists, plus sort / de-duplicate / trim / case clean-up), Encode/Decode (Base64 incl. UTF-16LE for PowerShell, URL encode/decode), Diff (text or JSON) and JSON (format, minify, validate with line and column).",
    "Password generator moved from Identity into the Tools tab.",
    "MS Graph: saved queries and batches now have a Load button that puts them back into the builder.",
    "Time tab: the Converter pill is now called Time converter.",
    "Layout: panels now line up with the header and cog button on both sides.",
    "Settings: removed the highlight ring on the first dropdown when the pop-up opens.",
    "Sharper toolbar icon at 16 and 32 px.",
    "Checked every tab, the About pop-up and Settings in both light and dark themes."] },
  { version: "0.15.3", date: "2026-11-22", items: ["Cron: the Text mode is now called Parser, and the next-runs heading says they are in your local time.", "User guide: new section listing the Parser's limits (time zone, two-year window, Unix and Quartz differences, convert limits)."] },
  { version: "0.15.2", date: "2026-11-18", items: ["Settings restyled to match Runbook Recorder: section headings, full-width dropdowns for Theme and Open in, and Cancel / Save buttons. Changes now apply when you press Save."] },
  { version: "0.15.1", date: "2026-11-18", items: ["Cog button now uses the same cogwheel icon as Runbook Recorder, at 20 px."] },
  { version: "0.15.0", date: "2026-11-18", items: ["Settings now opens as a pop-up over the toolkit (like Runbook Recorder) instead of a separate page. The same settings are still available from the extension's options page.", "Header symbols are now 22 px inside the 36 × 31 px buttons."] },
  { version: "0.14.2", date: "2026-11-18", items: ["Header: logo, title and the swap and cog buttons are now sized to match Runbook Recorder.", "Default open mode is now New tab (the full-width page). Anyone who has already chosen Side panel in Settings keeps it."] },
  { version: "0.14.1", date: "2026-11-18", items: ["Password generator: a minimum count per character type (default 1) and an optional maximum for symbols, with clear messages when the numbers can't fit the length."] },
  { version: "0.14.0", date: "2026-11-18", items: ["New Password generator (Identity tab, Password pill): length, count, character types, exclude ambiguous characters, entropy estimate, copy per password or all. Uses the secure browser random generator; passwords are never stored."] },
  { version: "0.13.4", date: "2026-11-18", items: ["Fixed the whole page nudging sideways when switching between short and long tabs (the scrollbar appearing and disappearing). Space for the scrollbar is now always reserved."] },
  { version: "0.13.3", date: "2026-11-18", items: ["Header: the swap (side panel / tab) and cog buttons are now the same size as the logo, with larger symbols."] },
  { version: "0.13.2", date: "2026-11-18", items: ["Cron: switching between GUI Builder and Text no longer shifts the page. The expression box now stays in the same place in both modes, with the field builder below it."] },
  { version: "0.13.1", date: "2026-11-18", items: ["Saviynt rule builder: added the 5 encrypted (encryptedCp1–5) and 5 hashed (hashedCp1–5) custom properties to the attribute list."] },
  { version: "0.13.0", date: "2026-11-18", items: ["Saviynt rule builder: Import now also accepts the text from Saviynt's own GUI rule builder (Users.attribute is updated, Users.employeeType =Student, with brackets and AND/OR). It is converted into editable rows and the output is the Advance Config format.", "User guide: documented the GUI-rule import and the operators it understands."] },
  { version: "0.12.2", date: "2026-11-18", items: ["Cron: the next-run list now applies the Quartz L, W and # modifiers (last day, nearest weekday, nth weekday) correctly instead of ignoring them, and the description reads e.g. \"on the last Friday of the month\"."] },
  { version: "0.12.1", date: "2026-11-18", items: ["User guide: new section explaining the Quartz L, W and # characters with examples."] },
  { version: "0.12.0", date: "2026-11-18", items: ["Cron: new Format option, Quartz or Unix crontab (5 fields, 0–6 days, macros like @daily, and a warning when day-of-month and day-of-week both apply).", "Cron: Convert panel shows the same schedule in the other format, with Copy and Open. It explains anything that can't be converted.", "User guide: full Cron section covering both formats and the differences between them."] },
  { version: "0.11.1", date: "2026-11-18", items: ["Cron: the summary now reads like a schedule (e.g. \"at 07:00, 11:00, 13:00, 17:00, on Monday to Friday\") instead of counting selected values, and the Resolved values panel no longer cuts text off."] },
  { version: "0.11.0", date: "2026-11-17", items: ["Theme setting (Settings): Follow system (default), Light or Dark. Applies to the panel, settings, user guide and What's new pages, and updates open panels straight away."] },
  { version: "0.10.0", date: "2026-11-17", items: ["Tabs combined: Cron and the time converter are now under one Time tab (Cron | Converter), and JWT moved into Identity.", "The tab bar now has four tabs: Rule builders, MS Graph, Identity and Time."] },
  { version: "0.9.0", date: "2026-11-17", items: ["New Identity tab: GUID ↔ ImmutableId (also raw bytes and LDAP filter form), SID ↔ binary with domain/RID breakdown, and a userAccountControl decoder/builder."] },
  { version: "0.8.1", date: "2026-11-17", items: ["Settings: saved items can now be cleared by category (Saviynt rules, Entra rules, MS Graph queries, MS Graph batches) as well as all at once."] },
  { version: "0.8.0", date: "2026-11-17", items: ["MS Graph: Save button on the query and batch builders, with a Saved list (Copy and delete) under each."] },
  { version: "0.7.1", date: "2026-11-17", items: ["The Graph tab is now called MS Graph."] },
  { version: "0.7.0", date: "2026-11-17", items: ["New Graph tab: Query builder ($select, $filter, $expand, $search, $orderby, $top, $count, with the ConsistencyLevel header warning) and Batch builder (up to 20 requests, dependsOn, JSON bodies).", "Saviynt and Entra rule builders are now grouped under one Rule builders tab. The sub-tab you used last is remembered."] },
  { version: "0.6.2", date: "2026-11-17", items: ["Time tab: a date typed without a time is now read as local midnight (it was being read as UTC)."] },
  { version: "0.6.1", date: "2026-11-17", items: ["All dates and times now use yyyy-mm-dd (24-hour times), including the Cron, Time and JWT tabs, the build date and this page."] },
  { version: "0.6.0", date: "2026-11-17", items: ["Accent colour changed from orange to the icon's cyan throughout (warnings stay amber).", "Icon added to the About dialog, User guide and What's new pages."] },
  { version: "0.5.1", date: "2026-11-17", items: ["The new-version dot on the cog is now cyan to match the icon."] },
  { version: "0.5.0", date: "2026-11-17", items: ["New What's new page (cog menu). A dot appears on the cog when there's a version you haven't looked at yet."] },
  { version: "0.4.0", date: "2026-11-17", items: ["Cog menu with Settings, User guide and About.", "User guide page and About dialog."] },
  { version: "0.3.0", date: "2026-11-17", items: ["New Cron tab: Quartz builder, plain-English description, next 5 runs and resolved values.", "New Time tab: Unix timestamp, Windows FileTime and date conversion.", "New JWT tab: decode header and payload, key claims and expiry status.", "Tab bar scrolls sideways when the panel is narrow."] },
  { version: "0.2.1", date: "2026-11-17", items: ["Saviynt rule builder: only isupdated conditions are wrapped in brackets by default. Grouping still comes from the ( ) steppers, and importing keeps your existing brackets."] },
  { version: "0.2.0", date: "2026-11-17", items: ["Open the toolkit in a full tab (⤢) or back in the side panel (◧).", "Settings page: choose whether the toolbar icon opens the side panel or a new tab, and clear saved rules.", "New icon and header logo."] },
  { version: "0.1.0", date: "2026-11-17", items: ["Saviynt Advanced and Entra Dynamic rule builders with import, bracket grouping, copy and saved rules."] },
];
