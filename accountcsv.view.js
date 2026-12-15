import { h } from "./builder.js";
import { createStatus } from "./status.js";
import { fileNameField } from "./filenamefield.js";
import { resolveFileName } from "./lib/filename.js";
import { parseCsv, toCsv } from "./lib/csv.js";
import { createSavedList } from "./saved.js";
import { FIXED_COLUMNS, DEFAULT_COLUMNS, STATUS_VALUES, STATUS_LABELS, OWNER_TYPES, OPERATIONS, OWNER_RANKS, headerFor, labelFor, isEntitlement, entKey, customKey, sortColumns, parseAccountGrid, checkAccounts, buildAccountCsv, addUsernameRows, generatedFileName } from "./lib/accountcsv.js";

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const SELECTS = { status: STATUS_VALUES.map((v) => [v, STATUS_LABELS[v] || v]), ownertype: OWNER_TYPES.map((v) => [v, v]), operation: OPERATIONS.map((v) => [v, v]), ownerrank: OWNER_RANKS.map((v) => [v, v === "26" ? "26 - Primary certifier" : v === "27" ? "27 - Secondary certifier" : v]) };

export function createAccountCsvView() {
  let columns = [...DEFAULT_COLUMNS], rows = [columns.map(() => "")], style = "docs", eol = "\r\n", bom = false, importOpen = false, unOpen = false, sameName = true;
  let fillCol = "", fillVal = "", fillEmpty = false, undoSnap = null, importName = "";
  const status = createStatus();
  let saveOpen = false, saveName = "";
  // Saved column sets: one line of headers, loaded back through the same header reader the importer uses.
  const loadSet = (text) => {
    const t = parseAccountGrid(parseCsv(text));
    if (!t.columns.length) { status.show("That column set has no Saviynt account columns", { kind: "bad", ttl: 4000 }); return; }
    snap(); columns = t.columns; rows = [columns.map(() => "")]; drawAll(); status.show("Column set loaded", { undo, ttl: 6000 });
  };
  const savedSets = createSavedList("account-csv", "Column sets", loadSet, { section: true });
  const saveEl = h("div", { class: "panel", hidden: true });
  const doSave = () => { savedSets.save(toCsv(columns.map((k) => headerFor(k, "docs")), [], { eol: "\n" }).trim(), saveName); saveOpen = false; saveName = ""; drawSave(); status.show("Column set saved", { ttl: 3000 }); };
  function drawSave() {
    saveEl.hidden = !saveOpen;
    const inp = h("input", { placeholder: "name this column set", value: saveName, style: "width:220px", "aria-label": "Name for the column set", oninput: (e) => { saveName = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") doSave(); else if (e.key === "Escape") { saveOpen = false; drawSave(); } } });
    put(saveEl, h("div", { class: "line", style: "margin:0" }, inp, h("button", { class: "btn primary", onclick: doSave }, "Save"), h("button", { class: "btn", onclick: () => { saveOpen = false; drawSave(); } }, "Cancel"), h("span", { class: "hint" }, "Saves the column list (not the rows). Open it again from Saved items.")));
    if (saveOpen) inp.focus();
  }
  const root = h("div", { class: "csvview" }), barEl = h("div", { class: "panel" }), colsEl = h("div", { class: "panel" }), gridEl = h("div", { class: "panel" }), checkEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" });
  const importTa = h("textarea", { rows: 5, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "Paste a CSV, or rows copied from Excel (first row = column names), or choose a file" });
  const unTa = h("textarea", { rows: 5, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "One user name per line" });
  const fileInput = h("input", { type: "file", accept: ".csv,.txt,.tsv,text/csv,text/plain", style: "display:none", onchange: async (e) => { await readFile(e.target.files[0]); e.target.value = ""; } });
  const fileHint = h("span", { class: "hint" }, "Replace discards the current rows; Add keeps them");
  const fname = fileNameField();
  const hasData = () => rows.some((r) => r.some((v) => String(v ?? "").trim() !== ""));
  const snap = () => { undoSnap = { columns: [...columns], rows: rows.map((r) => [...r]) }; };
  function undo() { if (!undoSnap) return; ({ columns, rows } = { columns: [...undoSnap.columns], rows: undoSnap.rows.map((r) => [...r]) }); undoSnap = null; drawAll(); status.show("Undone", { kind: "neu", ttl: 2000 }); }

  // Columns: keep them in Saviynt's order, whatever order they were added in.
  function setColumns(next) { const sorted = sortColumns(next), map = sorted.map((k) => columns.indexOf(k)); rows = rows.map((r) => map.map((i) => (i < 0 ? "" : r[i]))); columns = sorted; }
  const addCol = (k) => { if (!k || columns.includes(k)) return; setColumns([...columns, k]); drawAll(); };
  const removeCol = (k) => { snap(); const keep = columns.filter((c) => c !== k); const map = keep.map((c) => columns.indexOf(c)); rows = rows.map((r) => map.map((i) => r[i])); columns = keep; if (!rows.length) rows = [columns.map(() => "")]; drawAll(); status.show(`Removed ${headerFor(k, style)}`, { undo, ttl: 6000 }); };

  async function readFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { importOpen = true; drawBar(); fileHint.textContent = `${file.name} is over 5 MB. That's too large to import here.`; return; }
    const buf = new Uint8Array(await file.arrayBuffer());
    const enc = buf[0] === 0xff && buf[1] === 0xfe ? "utf-16le" : buf[0] === 0xfe && buf[1] === 0xff ? "utf-16be" : "utf-8";
    const text = new TextDecoder(enc).decode(buf).replace(/^﻿/, "");
    if (!hasData()) { doImport("replace", text, file.name); return; }
    importTa.value = text; importName = file.name; importOpen = true; drawBar();
    fileHint.textContent = `Loaded ${file.name}. The table already has rows: replace them, or add these rows?`;
  }
  function doImport(mode, text = importTa.value, name = importName) {
    if (!text.trim()) return;
    const t = parseAccountGrid(parseCsv(text, text.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : undefined));
    if (!t.columns.length) { importOpen = true; drawBar(); fileHint.textContent = "No Saviynt account columns found in the first row. It needs headers such as ACCOUNT NAME and ENDPOINT."; return; }
    snap();
    if (mode === "add" && hasData()) {
      const all = sortColumns([...new Set([...columns, ...t.columns])]), at = (cs, r, k) => { const i = cs.indexOf(k); return i < 0 ? "" : r[i]; };
      rows = [...rows.map((r) => all.map((k) => at(columns, r, k))), ...t.rows.map((r) => all.map((k) => at(t.columns, r, k)))]; columns = all;
    } else { columns = t.columns; rows = t.rows.length ? t.rows : [columns.map(() => "")]; }
    importOpen = false; importTa.value = ""; importName = ""; fileHint.textContent = "Replace discards the current rows; Add keeps them";
    drawAll(); status.show(`Loaded ${t.rows.length} row${t.rows.length === 1 ? "" : "s"}${name ? ` from ${name}` : ""}.${t.entitlements.length ? ` Kept as entitlement type columns: ${t.entitlements.join(", ")}.` : ""}`, { undo, ttl: 9000 });
  }

  const csvText = (o = {}) => buildAccountCsv(columns, rows, { style, eol, bom, ...o });
  const generated = () => generatedFileName(columns, rows);
  const importBtn = h("button", { class: "btn", onclick: () => { importOpen = !importOpen; drawBar(); } }, "Import CSV…");
  const copyBtn = h("button", { class: "btn", onclick: () => { navigator.clipboard.writeText(csvText({ eol: "\n", bom: false })); status.show(`✓ Copied ${checkAccounts(columns, rows).used} row${checkAccounts(columns, rows).used === 1 ? "" : "s"}`, { kind: "neu", ttl: 2000 }); } }, "Copy");
  const dlBtn = h("button", { class: "btn primary", onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([csvText()], { type: "text/csv;charset=utf-8" })), download: resolveFileName(fname.value(), generated()) }); document.body.append(a); a.click(); a.remove(); } }, "Download .csv");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, importBtn,
    h("button", { class: "btn", onclick: () => { snap(); rows = [columns.map(() => "")]; drawAll(); status.show("Cleared the rows", { undo, ttl: 6000 }); } }, "Clear rows"),
    status.el, h("span", { class: "spacer" }), copyBtn, dlBtn);

  function drawBar() {
    importBtn.textContent = importOpen ? "Close import" : "Import CSV…";
    barEl.hidden = !importOpen;
    put(barEl, importOpen ? h("div", {}, h("div", { class: "hint", style: "margin-bottom:6px" }, "A file or pasted CSV. Columns are matched by name (USER NAME, User Name and USERNAME all work)."), importTa,
      h("div", { class: "line", style: "margin-top:6px" }, h("button", { class: "btn", onclick: () => fileInput.click() }, "Choose file…"), fileInput,
        h("button", { class: "btn", onclick: () => doImport("replace") }, "Replace columns and rows"), h("button", { class: "btn", onclick: () => doImport("add") }, "Add rows"), fileHint)) : null);
  }

  function drawCols() {
    const missing = FIXED_COLUMNS.filter((c) => !columns.includes(c.key));
    const nextCustom = () => { let n = 1; while (columns.includes(customKey(n))) n++; return n; };
    const cpInp = h("input", { class: "mono", type: "number", min: "1", max: "65", style: "width:70px", placeholder: String(nextCustom()), "aria-label": "Custom property number" });
    const entInp = h("input", { class: "mono", style: "width:130px", placeholder: "e.g. Groups", maxlength: "60", spellcheck: "false", "aria-label": "Entitlement type name", title: "The column header is the entitlement type's name; each cell holds an entitlement value" });
    const addEnt = () => { const n = entInp.value.trim(); if (!n) return; if (columns.some((c) => headerFor(c, style).toLowerCase() === n.toLowerCase())) { status.show(`${n} is already a column`, { kind: "bad", ttl: 4000 }); return; } addCol(entKey(n)); };
    entInp.addEventListener("keydown", (e) => { if (e.key === "Enter") addEnt(); });
    put(colsEl, h("div", { class: "head" }, h("span", { class: "label" }, "Columns"), h("span", { class: "spacer" }),
        h("button", { class: "btn", title: "Save this list of columns to Saved items", onclick: () => { saveOpen = !saveOpen; drawSave(); } }, "Save…"),
        h("span", { class: "hint" }, "Headers"),
        h("select", { "aria-label": "Header style", title: "How the header row is written", onchange: (e) => { style = e.target.value; drawAll(); } },
          [["docs", "Spaced (ACCOUNT NAME, ENDPOINT NAME)"], ["compact", "No spaces (ACCOUNTNAME, ENDPOINTNAME)"]].map(([v, l]) => { const o = h("option", { value: v }, l); if (v === style) o.selected = true; return o; }))),
      h("div", { class: "tg" }, columns.map((k) => h("span", { class: "chip", title: FIXED_COLUMNS.find((c) => c.key === k)?.hint || (isEntitlement(k) ? "Entitlement type: each cell is an entitlement value" : "Custom property") }, h("span", { class: "nm" }, headerFor(k, style)),
        h("button", { class: "mv", title: "Remove column", "aria-label": `Remove ${headerFor(k, style)}`, onclick: () => removeCol(k) }, "✕")))),
      missing.length || true ? h("div", { class: "tg quick", style: "margin-top:6px" }, missing.map((c) => h("button", { title: c.hint, onclick: () => addCol(c.key) }, `+ ${labelFor(c.key)}`)),
        h("span", { class: "hint", style: "margin-left:6px" }, "Entitlement type"), entInp, h("button", { onclick: addEnt }, "+ Add"),
        h("span", { class: "hint", style: "margin-left:6px" }, "Custom property"), cpInp,
        h("button", { onclick: () => addCol(customKey(parseInt(cpInp.value, 10) || nextCustom())) }, "+ Add")) : null);
  }

  function cell(k, i, key) {
    const r = rows[i], opts = SELECTS[key], val = r[k] ?? "";
    const done = () => drawCheckAndOut();
    if (opts) {
      const sel = h("select", { "aria-label": `${headerFor(key, style)} row ${i + 1}`, onchange: (e) => { r[k] = e.target.value; done(); } },
        h("option", { value: "" }, ""), ...opts.map(([v, l]) => h("option", { value: v }, l)));
      if (val && !opts.some(([v]) => v.toLowerCase() === String(val).toLowerCase())) sel.append(h("option", { value: val }, `${val} (not valid)`));
      sel.value = opts.find(([v]) => v.toLowerCase() === String(val).toLowerCase())?.[0] ?? val; return h("td", {}, sel);
    }
    const inp = h("input", { class: "mono", value: val, spellcheck: "false", "aria-label": `${headerFor(key, style)} row ${i + 1}` });
    inp.addEventListener("input", () => { r[k] = inp.value; done(); });
    inp.addEventListener("paste", (e) => {   // a block copied from Excel fills several cells
      const text = e.clipboardData?.getData("text") || ""; if (!/[\t\n]/.test(text.replace(/\r?\n$/, ""))) return;
      e.preventDefault(); snap();
      parseCsv(text, "\t").forEach((line, dr) => { while (rows.length <= i + dr) rows.push(columns.map(() => "")); line.forEach((v, dc) => { if (k + dc < columns.length) rows[i + dr][k + dc] = v; }); });
      drawAll(); status.show("Pasted", { undo, ttl: 6000 });
    });
    return h("td", {}, inp);
  }
  function drawGrid() {
    const table = h("table", { class: "csvt" }, h("thead", {}, h("tr", {}, columns.map((k) => h("th", {}, headerFor(k, style))), h("th", {}, ""))),
      h("tbody", {}, rows.map((r, i) => h("tr", {}, columns.map((key, k) => cell(k, i, key)),
        h("td", { class: "ra" },
          h("button", { class: "btn ic", title: "Duplicate row", "aria-label": `Duplicate row ${i + 1}`, onclick: () => { rows.splice(i + 1, 0, [...r]); drawAll(); } }, "⧉"),
          h("button", { class: "btn ic", title: "Delete row", "aria-label": `Delete row ${i + 1}`, onclick: () => { rows.splice(i, 1); if (!rows.length) rows.push(columns.map(() => "")); drawAll(); } }, "✕"))))));
    const fillSel = h("select", { "aria-label": "Column to fill", onchange: (e) => { fillCol = e.target.value; drawFillValue(); } }, [h("option", { value: "" }, "choose…"), ...columns.map((k) => { const o = h("option", { value: k }, headerFor(k, style)); if (k === fillCol) o.selected = true; return o; })]);
    const fillWrap = h("span", { style: "display:contents" });
    const drawFillValue = () => {
      const opts = SELECTS[fillCol];
      put(fillWrap, opts ? h("select", { "aria-label": "Value", onchange: (e) => { fillVal = e.target.value; } }, [h("option", { value: "" }, "choose…"), ...opts.map(([v, l]) => { const o = h("option", { value: v }, l); if (v === fillVal) o.selected = true; return o; })])
        : h("input", { class: "mono grow", value: fillVal, placeholder: fillCol === "endpoint" ? "endpoint name, e.g. Entra ID" : "value", spellcheck: "false", "aria-label": "Value", oninput: (e) => { fillVal = e.target.value; } }));
    };
    drawFillValue();
    put(gridEl, h("div", { class: "head" }, h("span", { class: "label" }, `Rows (${rows.length})`), h("span", { class: "spacer" }),
        h("button", { class: "btn", title: "Add one row per user name from a pasted list", onclick: () => { unOpen = !unOpen; drawAll(); } }, unOpen ? "Close user names" : "Add user names…"),
        h("button", { class: "btn", onclick: () => { rows.push(columns.map(() => "")); drawAll(); } }, "+ Add row")),
      unOpen ? h("div", {}, unTa, h("div", { class: "line", style: "margin-top:6px" }, h("button", { class: "btn", onclick: doUsernames }, "Add as rows"),
        h("label", { class: "opt", style: "margin:0" }, h("input", { type: "checkbox", checked: sameName, onchange: (e) => { sameName = e.target.checked; } }), h("span", {}, "Account name the same as the user name")),
        h("span", { class: "hint" }, "Duplicates are skipped"))) : null,
      columns.length ? h("div", { class: "line", style: "margin-top:6px;flex-wrap:wrap" }, h("span", { class: "hint" }, "Set column"), fillSel, h("span", { class: "hint" }, "to"), fillWrap,
        h("label", { class: "opt", style: "margin:0" }, h("input", { type: "checkbox", checked: fillEmpty, onchange: (e) => { fillEmpty = e.target.checked; } }), h("span", {}, "only empty cells")),
        h("button", { class: "btn", onclick: doFill }, "Apply")) : null,
      columns.length ? h("div", { class: "csvwrap" }, table) : h("div", { class: "hint" }, "Add a column to start."),
      h("div", { class: "hint", style: "margin-top:6px" }, "Upload in Saviynt: Admin → Identity Repository → Accounts → Actions → Upload Account, choose the security system the endpoint belongs to, then upload this file. Paste a block from Excel into any cell to fill several cells and rows."));
  }
  function doUsernames() {
    snap(); const r = addUsernameRows(columns, rows, unTa.value, { sameAccountName: sameName }); columns = r.columns; rows = r.rows.length ? r.rows : [columns.map(() => "")]; unTa.value = ""; unOpen = false;
    drawAll(); status.show(`Added ${r.added} user${r.added === 1 ? "" : "s"}${r.skipped ? `, skipped ${r.skipped} duplicate${r.skipped === 1 ? "" : "s"}` : ""}`, { undo, ttl: 6000 });
  }
  function doFill() {
    const k = columns.indexOf(fillCol); if (k < 0) return; snap();
    rows.forEach((r) => { if (!fillEmpty || String(r[k] ?? "").trim() === "") r[k] = fillVal; });
    drawAll(); status.show(`Set ${headerFor(fillCol, style)} on ${fillEmpty ? "empty cells" : "all rows"}`, { undo, ttl: 5000 });
  }

  function drawCheck(res) {
    const lv = { bad: "⛔", warn: "⚠", info: "ℹ" }, ord = { bad: 0, warn: 1, info: 2 }, list = [...res.issues].sort((a, b) => ord[a.level] - ord[b.level]), shown = list.slice(0, 40);
    put(checkEl, h("div", { class: "head" }, h("span", { class: "label" }, "Checks"), h("span", { class: "spacer" }), h("span", { class: "hint" }, `${res.used} account${res.used === 1 ? "" : "s"}`)),
      list.length ? shown.map((i) => h("div", { class: "chk " + i.level }, `${lv[i.level]} `, h("b", {}, `Row ${i.row + 1}: `), i.text)) : h("div", { class: "banner ok" }, res.used ? "✓ No problems found" : "Add some rows to check them."),
      list.length > shown.length ? h("div", { class: "hint" }, `…and ${list.length - shown.length} more`) : null);
  }
  function drawOut() {
    fname.setPlaceholder(resolveFileName("", generated()));
    const csv = csvText(), lines = csv.split(/\r?\n/), preview = lines.length > 40 ? lines.slice(0, 40).join("\n") + `\n… (${checkAccounts(columns, rows).used} data rows in total)` : csv;
    put(outEl, h("div", { class: "head" }, h("span", { class: "label" }, "CSV output")),
      h("pre", { style: "max-height:240px;overflow:auto;word-break:normal;white-space:pre" }, preview), fname.el,
      h("details", { class: "fopts" }, h("summary", {}, "File options"),
        h("div", { class: "line", style: "margin-top:6px" }, h("span", { class: "hint" }, "Line endings"),
          h("select", { onchange: (e) => { eol = e.target.value; drawOut(); } }, [["\r\n", "Windows (CRLF)"], ["\n", "Unix (LF)"]].map(([v, l]) => { const o = h("option", { value: v }, l); if (v === eol) o.selected = true; return o; })),
          h("label", { class: "opt", style: "margin:0" }, h("input", { type: "checkbox", checked: bom, onchange: (e) => { bom = e.target.checked; drawOut(); } }), h("span", {}, "UTF-8 BOM (for Excel)")))),
      h("div", { class: "hint", style: "margin-top:4px" }, "Copy uses LF line endings. Nothing leaves this window."));
  }
  function drawCheckAndOut() { drawCheck(checkAccounts(columns, rows)); drawOut(); }
  function drawAll() { drawBar(); drawCols(); drawGrid(); drawCheckAndOut(); }

  root.append(barEl, colsEl, saveEl, gridEl, checkEl, outEl);
  root.rail = { label: "Saved items", saved: [savedSets.el], saveCopy: (t, n) => savedSets.save(t, n) };
  drawAll();
  return root;
}
