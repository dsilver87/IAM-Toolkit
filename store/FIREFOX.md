# Firefox Add-ons (AMO) submission: IAM Toolkit 1.0.0

Upload `iam-toolkit-firefox.zip` (built by `dev/firefox-zip.sh`) at https://addons.mozilla.org/developers/. Choose **On this site** (listed on AMO). Use the same Google/Mozilla-independent Firefox account as your other add-ons; the Firefox Account email can be danielsilverdev@gmail.com.

The Firefox build is the Chrome build with only `manifest.json` changed: `background.scripts` instead of a service worker, the add-on ID, and the data collection declaration (`none`). `version_name` is dropped because Firefox ignores it. It passes `web-ext lint` with no errors or warnings.

## Upload step
- Compatibility: tick **Firefox for desktop**. Untick **Firefox for Android**: the toolkit opens as a full-page workspace built for a large screen and isn't designed for phones.
- Source code: **No**. There's no build step, minification or bundling. What's in the zip is the readable source.

## Listing fields

**Name:** IAM Toolkit

**Add-on URL (slug):** iam-toolkit

**Summary (max 250 characters):**
Rule builders, decoders and Graph tools for identity engineers: Saviynt, Entra dynamic groups, Microsoft Graph, JWT, cron and time tools. Runs entirely in your browser; nothing is collected or sent.

**Description:**
IAM Toolkit is a set of everyday tools for identity and access management engineers, in one workspace that opens in a browser tab. Everything runs inside your browser. Nothing is collected or sent anywhere.

SAVIYNT
• Advance Config rule builder: build, import and group conditions with AND / OR, date helpers and bracket checking
• User import CSV creator: build and clean Saviynt user import files, with dates sorted out and problems flagged before you upload

MICROSOFT
• Entra user and device dynamic-group rule builders, with import and efficiency tips
• Graph query builder: $filter, $select, $expand, $search and $orderby, with readable and encoded URLs
• Graph batch builder: combine requests into a $batch payload, with dependencies and a repeat-for-a-list helper
• Entra group members CSV: build the bulk add or remove file

DECODERS
• GUID / ImmutableId, SID, userAccountControl, JWT, Base64 / URL

TIME
• Cron (Quartz and Unix crontab) with next-run preview and conversion, and a time converter for Unix, Windows FileTime and time zones

TOOLS
• List compare and clean-up, text diff, JSON formatter, password generator

FEATURES
• Save your own rules, queries and column sets, with ready-made examples to start from
• Light, dark or system theme; collapsible sidebar; keyboard find (Ctrl+K / ⌘K); Alt+Shift+Y opens the toolkit
• Back up and restore your saved items from Settings
• No account, no analytics, no network requests, no host permissions

Not affiliated with or endorsed by Saviynt or Microsoft. Product names are used only to describe what the tools work with.

**This add-on is experimental:** leave unticked.
**This add-on requires payment, non-free services or software, or additional hardware:** leave unticked.

**Firefox categories (up to 2):** Web Development, Other.
**Firefox for Android categories:** not needed, because Android is unticked. If the form insists, choose Other.

**Support email:** danielsilverdev@gmail.com
**Support website:** https://github.com/dsilver87/IAM-Toolkit/issues

**License:** MIT License.

**This add-on has a privacy policy:** tick it and paste the text of `PRIVACY.md` (AMO takes the policy as text, not a URL), or the link https://github.com/dsilver87/IAM-Toolkit/blob/main/PRIVACY.md if the form has a link field. The extension transmits no data, so this is optional, but providing it does no harm.

**Notes for reviewers:**
No account or login is needed; there is nothing to configure. Click the toolbar icon (or press Alt+Shift+Y) to open the toolkit in a tab.

The extension makes no network requests and has no host permissions. Permissions: `storage` (saved rules, queries and settings in local extension storage) and `clipboardWrite` (the Copy buttons). The data collection declaration is `none`.

The code is plain ES modules and CSS with no build step, bundler, minifier or third-party libraries, so the submitted zip is the source. Open `panel.html` to see the entry point. The only dynamic markup insertion is the settings form, which uses a static template (settings.js, via DOMParser), and the code has no eval or remote code. Unit tests are in the public repo: https://github.com/dsilver87/IAM-Toolkit

Background script: `background.js` opens the toolkit in a tab (or focuses it if already open) and shows a "NEW" badge until the What's new page has been opened.

## Screenshots
AMO takes up to 10 screenshots. Upload the six in `store/screenshots/` (any size; these are 1280×800). No promo tiles are needed.

## Later updates
Each new version: `dev/release.sh <v>`, `dev/store-zip.sh` for Chrome, `dev/firefox-zip.sh` for Firefox. The add-on ID in the Firefox manifest must never change.
