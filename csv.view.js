import { createStatus } from "./status.js";
import { h } from "./builder.js";
import { createSavedList } from "./saved.js";
import { CSV_SNIPPETS } from "./lib/snippets.js";
import { moveIndex } from "./lib/reorder.js";
import { sortable, altArrowMove, focusRow } from "./reorder.js";
import { SAVIYNT_ATTRIBUTES } from "./lib/saviyntRule.js";
import { parseSet, serializeSet, templateVars, expandDefaults } from "./lib/template.js";
import { attachSuggest } from "./suggest.js";
import { fileNameField } from "./filenamefield.js";
import { safeName, resolveFileName } from "./lib/filename.js";
import { parseColumnList, parseCsv, toCsv, gridToTable, dateReport, mergeTables, checkTable, fillColumn, addUsernames, matchHeader, looksLikeHeaderRow, tidyHeaders } from "./lib/csv.js";

const put = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));
const DEFAULT_QUICK = [["Identity", ["username", "firstname", "lastname", "email"]], ["Dates", ["startdate", "enddate"]], ["Job", ["employeeType", "title", "departmentname", "manager"]]].map(([n, c]) => ({ name: n, cols: c.join(",") }));
const QKEY = "csvQuickAdds";


export function createSaviyntCsvView() {
  let columns = ["username", "enddate"], rows = [["", ""]], eol = "\r\n", bom = false, importOpen = false, unOpen = false, pending = null, fillCol = "", fillVal = "", fillEmpty = false, defaults = {}, tvars = {}, defOpen = false;
  const status = createStatus();
  let quick = DEFAULT_QUICK.map((q) => ({ ...q })), quickOpen = false, optsOpen = false, saveOpen = false, saveName = "", savedTexts = [], importName = "", importNote = null, undoSnap = null, keepNote = false, pendingName = "";   // file name for the download, the note under the grid, the table before the last import
  const unTa = h("textarea", { rows: 5, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "One username per line" });
  const root = h("div", { class: "csvview" }), barEl = h("div", { class: "panel" }), colsEl = h("div", { class: "panel" }), gridEl = h("div", { class: "panel" }), checkEl = h("div", { class: "panel" }), outEl = h("div", { class: "panel" });
  const fileHint = h("span", { class: "hint" }, "Replace discards the current rows; Add keeps them");
  const hasData = () => rows.some((r) => r.some((v) => String(v ?? "").trim() !== ""));
  // A chosen or dropped file (UTF-8, or UTF-16 when it starts with that byte order mark) imports straight away into an empty table;
  // when the table already has rows it is loaded into the import box so you can choose Replace or Add rows.
  async function readFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { importOpen = true; drawBar(); fileHint.textContent = `${file.name} is over 5 MB — too large to import here.`; return; }
    const buf = new Uint8Array(await file.arrayBuffer());
    const enc = buf[0] === 0xff && buf[1] === 0xfe ? "utf-16le" : buf[0] === 0xfe && buf[1] === 0xff ? "utf-16be" : "utf-8";
    const text = new TextDecoder(enc).decode(buf);
    if (!hasData()) { importText(text, file.name, "replace"); return; }
    importTa.value = text; pendingName = file.name; importOpen = true; drawBar();
    fileHint.textContent = `Loaded ${file.name} — the table already has rows. Replace them, or add these rows to them?`;
  }
  const fileInput = h("input", { type: "file", accept: ".csv,.txt,.tsv,text/csv,text/plain", style: "display:none", onchange: async (e) => { await readFile(e.target.files[0]); e.target.value = ""; } });
  const importTa = h("textarea", { rows: 5, style: "width:100%;box-sizing:border-box;margin-top:5px", spellcheck: "false", placeholder: "Paste a CSV, or rows copied from Excel (first row = column names), or choose or drop a file" });
  const addInput = h("input", { class: "mono grow", placeholder: "Add a column (e.g. customproperty14)", spellcheck: "false" });
  addInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addCol(addInput.value); });
  attachSuggest(addInput, () => SAVIYNT_ATTRIBUTES, { onPick: (v) => addCol(v), clearOnEsc: true });
  addInput.addEventListener("paste", (e) => { const t = e.clipboardData?.getData("text") || ""; if (/[,;\t\r\n]/.test(t.trim())) { e.preventDefault(); addCol(t); } });

  function addCol(text) {
    const r = parseColumnList(text, columns); if (!(text || "").trim()) return;
    if (r.add.length) { r.add.forEach((n) => { columns.push(n); rows.forEach((x) => x.push("")); }); addInput.value = ""; drawAll(); }
    const bits = [];
    if (r.add.length) bits.push(`Added ${r.add.length === 1 ? r.add[0] : r.add.length + " columns"}`);
    if (r.dupes.length) bits.push(`${r.dupes.length === 1 ? r.dupes[0] + " is" : r.dupes.length + " columns are"} already in the table`);
    if (r.unknown.length) bits.push(`Not a Saviynt attribute: ${r.unknown.slice(0, 4).join(", ")}${r.unknown.length > 4 ? "…" : ""}`);
    if (!r.add.length && !r.unknown.length) addInput.value = "";
    status.show(bits.join(". "), { kind: r.unknown.length && !r.add.length ? "bad" : undefined, ttl: 5000 });
  }
  const removeCol = (k) => { columns.splice(k, 1); rows.forEach((r) => r.splice(k, 1)); drawAll(); };
  const moveColTo = (from, to) => { columns.splice(0, columns.length, ...moveIndex(columns, from, to)); rows.forEach((r, ix) => { rows[ix] = moveIndex(r, from, to); }); drawAll(); };
  const moveCol = (k, d, act) => { const j = k + d; if (j < 0 || j >= columns.length) return; moveColTo(k, j); focusRow(colsEl, j, act); };

  // Import, Clear rows, Copy and Download live in the workspace's button row; the import box opens under it.
  const importBtn = h("button", { class: "btn", onclick: () => { importOpen = !importOpen; drawBar(); } }, "Import CSV…");
  const outCsv = () => toCsv(columns, rows, { eol, bom });
  const copyBtn = h("button", { class: "btn", onclick: (e) => { navigator.clipboard.writeText(toCsv(columns, rows, { eol: "\n", bom: false })); status.show(`✓ Copied ${rows.length} row${rows.length === 1 ? "" : "s"}`, { kind: "neu", ttl: 2000 }); } }, "Copy");
  const generatedName = () => (importName ? importName.replace(/\.[^.]+$/, "") + "-updated" : "saviynt-users");
  const fname = fileNameField();
  const dlBtn = h("button", { class: "btn primary", onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([outCsv()], { type: "text/csv;charset=utf-8" })), download: resolveFileName(fname.value(), generatedName()) }); document.body.append(a); a.click(); a.remove(); } }, "Download .csv");
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, importBtn,
    h("button", { class: "btn", onclick: () => { rows = [columns.map(() => "")]; drawAll(); } }, "Clear rows"),
    status.el, h("span", { class: "spacer" }), copyBtn, dlBtn);
  function drawBar() {
    importBtn.textContent = importOpen ? "Close import" : "Import CSV…";
    barEl.hidden = !importOpen;
    put(barEl, importOpen ? h("div", {}, h("div", { class: "hint", style: "margin-bottom:6px" }, "A file or pasted CSV — or drag a file onto the page"), importTa, h("div", { class: "line", style: "margin-top:6px" },
        h("button", { class: "btn", onclick: () => fileInput.click() }, "Choose file…"), fileInput,
        h("button", { class: "btn", onclick: () => doImport("replace") }, "Replace columns and rows"),
        h("button", { class: "btn", title: "Keep the current rows and add these after them; new columns are added too", onclick: () => doImport("add") }, "Add rows"), fileHint)) : null);
  }
  const lk = (c) => String(c).trim().toLowerCase();
  const setDefault = (c, v) => { if (v === "") delete defaults[lk(c)]; else defaults[lk(c)] = v; };
  const hasDefaults = () => columns.some((c) => (defaults[lk(c)] ?? "") !== "");
  // The values new rows start with: the column defaults with {today+60}, {ticket} etc. filled in. null (and a status message) while a typed value is still empty.
  function fillRow(quiet) {
    if (!hasDefaults()) return columns.map(() => "");
    const r = expandDefaults(columns, defaults, tvars);
    if (r.missing.length) { if (!quiet) status.show(`Enter ${r.missing.join(", ")} first`, { kind: "bad", ttl: 4000 }); return null; }
    return r.values;
  }
  function applyDefaults() {
    if (!hasDefaults()) return;
    const v = fillRow(); if (!v) return;
    rows = rows.map((r) => r.map((x, k) => (v[k] !== "" ? v[k] : x))); drawAll(); status.show("Default values applied to every row", { ttl: 4000 });
  }
  function doSaveSet() { savedSets.save(serializeSet(columns, defaults), saveName); saveOpen = false; saveName = ""; drawAll(); status.show("Column set saved", { ttl: 3000 }); }
  // Remove every column (and the values in them); Undo brings the table back.
  function clearColumns() {
    if (!columns.length) return;
    undoSnap = { columns: [...columns], rows: rows.map((r) => [...r]), name: importName };
    columns = []; rows = [[]]; defaults = {}; keepNote = true; pending = null;
    drawAll(); status.show("Cleared all columns", { undo: undoImport });
  }
  function loadSet(text) {
    undoSnap = { columns: [...columns], rows: rows.map((r) => [...r]), name: importName };
    const set = parseSet(text); columns = set.columns; defaults = set.defaults; defOpen = hasDefaults();
    rows = [(hasDefaults() && fillRow(true)) || columns.map(() => "")]; keepNote = true; pending = null;
    drawAll(); status.show(hasDefaults() && templateVars(columns, defaults).some((n) => !tvars[n.toLowerCase()]) ? `Column set loaded. Enter ${templateVars(columns, defaults).join(", ")}, then add usernames` : "Column set loaded", { undo: undoImport });
  }
  // Quick-add groups: the + chips under the column box, editable and saved in the browser.
  const quickEl = h("div", { class: "tg quick" }), quickEdit = h("div");
  const saveQuick = () => { try { chrome.storage.local.set({ [QKEY]: quick }); } catch {} };
  const quickCols = (q) => q.cols.split(",").map((c) => c.trim()).filter(Boolean);
  function drawQuickChips() {
    put(quickEl, quick.filter((q) => q.name.trim() && quickCols(q).length).map((q) => h("button", { title: quickCols(q).join(", "), onclick: () => { quickCols(q).forEach(addCol); } }, `+ ${q.name.trim()}`)),
      quickOpen ? h("span", { class: "qstate" }, "Editing quick adds") : h("button", { class: "qedit", style: "margin-left:auto", title: "Change or add the + buttons", onclick: () => { quickOpen = true; drawQuickEdit(); quickEdit.querySelector(".qname")?.focus(); } }, "Edit quick adds"));
  }
  function drawQuickEdit() {
    drawQuickChips();
    if (!quickOpen) { put(quickEdit); return; }
    put(quickEdit, h("div", { class: "panel qpanel", onkeydown: (e) => { if (e.key === "Escape") { quickOpen = false; drawQuickEdit(); } } },
      h("div", { class: "head" }, h("span", { class: "label" }, "Quick-add groups"), h("span", { class: "spacer" }), h("span", { class: "hint" }, "Saves as you type")),
      ...quick.map((q, k) => {
        const known = (c) => SAVIYNT_ATTRIBUTES.some((a) => a.toLowerCase() === c.toLowerCase());
        const addInp = h("input", { class: "qadd", placeholder: "Add column…", spellcheck: "false", "aria-label": `Add a column to ${q.name || "this group"}` });
        attachSuggest(addInp, () => SAVIYNT_ATTRIBUTES, { clearOnEsc: true });
        const hint = h("span", { class: "hint qhint" });
        const add = () => {
          const v = addInp.value.trim(); if (!v) return;
          const exact = SAVIYNT_ATTRIBUTES.find((a) => a.toLowerCase() === v.toLowerCase());
          if (!exact) { hint.textContent = `"${v}" isn't a Saviynt attribute — pick one from the list.`; return; }
          if (!quickCols(q).some((c) => c.toLowerCase() === exact.toLowerCase())) { q.cols = [...quickCols(q), exact].join(","); saveQuick(); }
          drawQuickEdit(); quickEdit.querySelectorAll(".qadd")[k]?.focus();
        };
        addInp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
        addInp.addEventListener("change", add); addInp.addEventListener("input", () => { hint.textContent = ""; });
        const row = h("div", { class: "qrow" },
          h("div", { class: "line" },
            h("input", { class: "qname", value: q.name, placeholder: "Name", maxlength: "30", spellcheck: "false", "aria-label": "Group name", oninput: (e) => { q.name = e.target.value; saveQuick(); drawQuickChips(); } }),
            h("span", { class: "spacer" }),
            h("button", { class: "btn ic", title: "Delete this group", onclick: () => { quick.splice(k, 1); saveQuick(); drawQuickEdit(); } }, "✕")),
          h("div", { class: "tg qcols" }, quickCols(q).map((c, i, all) => {
            const setCols = (l) => { q.cols = l.join(","); saveQuick(); drawQuickEdit(); };
            const chip = h("span", { class: "chip" + (known(c) ? "" : " bad"), "data-rid": `${k}:${i}`, title: known(c) ? "" : "Not a known Saviynt attribute" },
              h("span", { class: "nm" }, c),
              h("button", { class: "mv", title: "Remove column", onclick: () => setCols(all.filter((x, j) => j !== i)) }, "✕"));
            chip.prepend(sortable(chip, { scope: "csvqcols" + k, axis: "x", getIndex: () => i, onMove: (from, to) => setCols(moveIndex(all, from, to)), handleClass: "dh mvh" })); return chip; }), addInp), hint);
        row.firstChild.prepend(sortable(row, { scope: "csvquick", axis: "y", getIndex: () => k, onMove: (from, to) => { quick = moveIndex(quick, from, to); saveQuick(); drawQuickEdit(); }, handleClass: "dh mvh" })); return row; }),
      h("div", { class: "line", style: "margin-top:8px" },
        h("button", { class: "btn", onclick: () => { quick.push({ name: "", cols: "" }); saveQuick(); drawQuickEdit(); quickEdit.querySelectorAll(".qname")[quick.length - 1]?.focus(); } }, "+ New group"),
        h("button", { class: "btn", onclick: () => { quick = DEFAULT_QUICK.map((q) => ({ ...q })); saveQuick(); drawQuickEdit(); } }, "Reset defaults"),
        h("span", { class: "spacer" }),
        h("button", { class: "btn", onclick: () => { quickOpen = false; drawQuickEdit(); } }, "Done"))));
  }
  altArrowMove(quickEdit, (rid, d) => { const [g, i] = rid.split(":").map(Number), l = quickCols(quick[g]), to = i + d; if (to < 0 || to >= l.length) return;
    quick[g].cols = moveIndex(l, i, to).join(","); saveQuick(); drawQuickEdit(); quickEdit.querySelector(`[data-rid="${g}:${to}"] .mv`)?.focus(); }, ["ArrowLeft", "ArrowRight"]);
  try { chrome.storage.local.get(QKEY).then((r) => { if (Array.isArray(r[QKEY])) { quick = r[QKEY]; drawQuickEdit(); } }); } catch {}
  drawQuickEdit();

  function drawCols() {
    const sets = h("select", { "aria-label": "Load a saved column set", title: "Load a saved column set", onchange: (e) => { const t = savedTexts[+e.target.value]; e.target.value = ""; if (t) loadSet(t.text); } },
      h("option", { value: "" }, savedTexts.length ? "Load a saved column set…" : "No saved column sets yet"), ...savedTexts.map((t, i) => { const t1 = t.text.split("\n")[0], cols = (t1.length > 50 ? t1.slice(0, 47) + "…" : t1) + (t.text.includes("\n") ? " (+ values)" : ""); return h("option", { value: String(i), title: t.text }, t.name ? `${t.name} — ${cols}` : cols); }));
    put(colsEl,
      h("div", { class: "head" }, h("span", { class: "label" }, "Columns"), h("span", { class: "spacer" }), sets,
        h("button", { class: "btn", disabled: !columns.length, title: "Remove every column (and the values in them)", onclick: clearColumns }, "Clear columns"),
        h("button", { class: "btn", disabled: !columns.length, title: "Save these column names as a named set you can load later", onclick: () => { saveOpen = !saveOpen; keepNote = true; drawAll(); if (saveOpen) document.getElementById("csv-setname")?.focus(); } }, "Save column set")),
      saveOpen ? h("div", { class: "line", style: "margin:6px 0" },
        h("input", { class: "grow", id: "csv-setname", value: saveName, placeholder: "Name this set, e.g. New Starter", maxlength: "60", spellcheck: "false", oninput: (e) => { saveName = e.target.value; },
          onkeydown: (e) => { if (e.key === "Enter") doSaveSet(); else if (e.key === "Escape") { saveOpen = false; keepNote = true; drawAll(); } } }),
        h("button", { class: "btn primary", onclick: doSaveSet }, "Save"),
        h("button", { class: "btn", onclick: () => { saveOpen = false; keepNote = true; drawAll(); } }, "Cancel")) : null,
      h("div", { class: "tg" }, columns.map((c, k) => { const chip = h("span", { class: "chip", "data-rid": String(k) },
        h("span", { class: "nm" }, c || "(blank)"),
        h("button", { class: "mv", title: "Remove column", "data-act": "left", onclick: () => removeCol(k) }, "✕"));   // data-act: where focus returns after an Alt+arrow move
        chip.prepend(sortable(chip, { scope: "csvcols", axis: "x", getIndex: () => k, onMove: moveColTo, handleClass: "dh mvh", title: "Drag to reorder, or Alt+←/→ with the ✕ focused" })); return chip; })),
      h("div", { class: "line", style: "margin-top:8px" }, addInput, h("button", { class: "btn", onclick: () => addCol(addInput.value) }, "Add")),
      defaultsPanel(),
      ...columns.map((c, k) => ({ c, k, m: matchHeader(c) })).filter((x) => x.m.status === "suggest").map(({ c, k, m }) => h("div", { class: "line chk warn", style: "margin-top:6px" },
        h("span", {}, `⚠ "${c}" isn't a Saviynt name — did you mean `, h("b", {}, m.to), "?"),
        h("button", { class: "btn", onclick: () => { if (columns.some((x, j) => j !== k && x.toLowerCase() === m.to.toLowerCase())) { drawAll(); status.show(`${m.to} is already a column`, { kind: "bad" }); return; } columns[k] = m.to; drawAll(); } }, "Rename"))),
      quickEl, quickEdit);
  }
  // Default values per column: saved with the set, filled into every new row. Typed values ({ticket}) are asked for once, here.
  function defaultsPanel() {
    if (!columns.length) return null;
    const headEl = h("div", { class: "line", style: "margin:0" }), prevEl = h("div", { class: "hint", style: "margin-top:4px" });
    // The button row and the preview are redrawn in place as you type, so a {ticket} box appears the moment a default uses it, without losing focus.
    function drawHead() {
      const vars = templateVars(columns, defaults), n = columns.filter((c) => (defaults[lk(c)] ?? "") !== "").length;
      put(headEl,
        h("button", { class: "btn", "aria-expanded": String(defOpen), title: "Values every new row starts with, saved with the column set", onclick: () => { defOpen = !defOpen; keepNote = true; drawAll(); } }, (defOpen ? "▾ " : "▸ ") + "Default values" + (n ? ` (${n})` : "")),
        ...vars.map((v) => h("label", { class: "line", style: "margin:0;gap:6px" }, h("span", { class: "hint" }, v + ":"),
          h("input", { class: "mono", style: "width:150px", value: tvars[v.toLowerCase()] || "", placeholder: "enter once", spellcheck: "false", "aria-label": `Value for ${v}`, oninput: (e) => { tvars[v.toLowerCase()] = e.target.value; drawPrev(); } }))),
        n ? h("button", { class: "btn", title: "Write the default values into every row already in the table", onclick: applyDefaults }, "Apply to all rows") : null);
      drawPrev();
    }
    function drawPrev() {
      const vars = templateVars(columns, defaults), pv = hasDefaults() ? expandDefaults(columns, defaults, Object.fromEntries(vars.map((v) => [v, tvars[v.toLowerCase()] || ""]))).values : [];
      prevEl.hidden = !pv.some((x) => x !== "");
      prevEl.textContent = "A new row gets: " + columns.map((c, k) => (pv[k] !== "" ? `${c} = ${pv[k]}` : null)).filter(Boolean).join(" · ");
    }
    drawHead();
    return h("div", { style: "margin-top:8px" }, headEl,
      defOpen ? h("div", { style: "margin-top:6px" },
        ...columns.map((c) => h("div", { class: "line", style: "margin:2px 0;gap:8px" },
          h("span", { class: "mono", style: "width:160px;flex:none;overflow:hidden;text-overflow:ellipsis", title: c }, c),
          h("input", { class: "mono grow", value: defaults[lk(c)] ?? "", placeholder: "blank = leave empty (clears the value)", spellcheck: "false", "aria-label": `Default value for ${c}`, oninput: (e) => { setDefault(c, e.target.value); drawHead(); } }))),
        h("div", { class: "hint", style: "margin-top:4px" }, "Placeholders: {today}, {today+60}, {today-7} (yyyy-mm-dd), {enddate} (another column's default), or any {name} you type once, like {ticket}. Save the column set to keep these."),
        prevEl) : null);
  }
  function doUsernames() {
    const fv = fillRow(); if (!fv) return;
    const r = addUsernames(columns, rows, unTa.value, hasDefaults() ? fv : null);
    columns = r.columns; rows = r.rows; unTa.value = ""; unOpen = false;
    drawAll(); status.show(`Added ${r.added} user${r.added === 1 ? "" : "s"}${r.skipped ? `, skipped ${r.skipped} duplicate${r.skipped === 1 ? "" : "s"}` : ""}`, { ttl: 5000 });
  }
  function doFill() {
    const k = columns.indexOf(fillCol); if (k < 0) return;
    rows = fillColumn(rows, k, fillVal, fillEmpty); drawAll(); status.show(`Filled ${columns[k]} on ${fillEmpty ? "empty cells" : "all rows"}`, { ttl: 4000 });
  }
  // Load a parsed table as the new columns/rows; capitalisation-only header mismatches are fixed, the rest reported.
  function applyTable(t) {
    const tidy = tidyHeaders(t.columns);
    columns = tidy.columns; rows = t.rows.length ? t.rows : [columns.map(() => "")];
    const parts = [`Loaded ${t.rows.length} row${t.rows.length === 1 ? "" : "s"}.`];
    if (tidy.fixed.length) parts.push(`Fixed capitalisation: ${tidy.fixed.map((f) => `${f.from} → ${f.to}`).join(", ")}.`);
    if (tidy.suggest.length) parts.push(`Check the suggested renames above.`);
    if (tidy.unknown.length) parts.push(`Not recognised: ${tidy.unknown.join(", ")} (kept as typed).`);
    status.show(parts.join(" "), { ttl: 8000 });
  }
  const dmyLabel = { mdy: "mm/dd/yyyy", dmy: "dd/mm/yyyy" };
  // Import text as the whole table (mode "replace") or as extra rows ("add"). keep = the snapshot to Undo back to, when re-reading with another date order.
  function importText(text, name, mode, order = "mdy", keep = null) {
    const grid = parseCsv(text), t = gridToTable(grid, order);
    if (!t.columns.length) return;
    const snap = keep || { columns: [...columns], rows: rows.map((r) => [...r]), name: importName };
    if (keep) { columns = [...keep.columns]; rows = keep.rows.map((r) => [...r]); importName = keep.name; }
    const tidy = tidyHeaders(t.columns), parts = [];
    if (mode === "add" && hasData()) {
      const m = mergeTables(columns, rows, { columns: tidy.columns, rows: t.rows });
      columns = m.columns; rows = m.rows;
      parts.push(`Added ${t.rows.length} row${t.rows.length === 1 ? "" : "s"}${name ? ` from ${name}` : ""}.`);
      if (m.addedColumns.length) parts.push(`New columns: ${m.addedColumns.join(", ")}.`);
      if (!importName && name) importName = name;
    } else {
      columns = tidy.columns; rows = t.rows.length ? t.rows : [columns.map(() => "")];
      parts.push(`Loaded ${t.rows.length} row${t.rows.length === 1 ? "" : "s"}${name ? ` from ${name}` : ""}.`);
      if (name) importName = name;
    }
    if (tidy.fixed.length) parts.push(`Fixed capitalisation: ${tidy.fixed.map((f) => `${f.from} → ${f.to}`).join(", ")}.`);
    if (tidy.suggest.length) parts.push("Check the suggested renames above.");
    if (tidy.unknown.length) parts.push(`Not recognised: ${tidy.unknown.join(", ")} (kept as typed).`);
    const dr = dateReport(grid, order);
    if (dr.count) parts.push(`${dr.count} date${dr.count === 1 ? "" : "s"} read as ${dmyLabel[order]}${dr.example ? `, e.g. ${dr.example.raw} → ${dr.example.iso}` : ""}.`);
    undoSnap = snap; keepNote = true; pending = null; importOpen = false; importTa.value = ""; pendingName = "";
    fileHint.textContent = "Replace discards the current rows; Add keeps them";
    importNote = { text: parts.join(" "), ambiguous: dr.ambiguous, order, redo: { text, name, mode } };
    drawAll();
  }
  const doImport = (mode) => { if (importTa.value.trim()) importText(importTa.value, pendingName, mode); };
  function undoImport() { if (!undoSnap) return; ({ columns, rows } = { columns: [...undoSnap.columns], rows: undoSnap.rows.map((r) => [...r]) }); importName = undoSnap.name; importNote = null; undoSnap = null; keepNote = false; drawAll(); status.show("Undone", { kind: "neu", ttl: 2000 }); }
  const reread = (order) => { const n = importNote; if (n && undoSnap) importText(n.redo.text, n.redo.name, n.redo.mode, order, undoSnap); };

  function pasteData(grid, r, k) {
    grid.forEach((line, dr) => {
      while (rows.length <= r + dr) rows.push(columns.map(() => ""));
      line.forEach((val, dc) => { if (k + dc < columns.length) rows[r + dr][k + dc] = val; });
    });
  }
  function pasteInto(e, r, k) {
    const text = e.clipboardData?.getData("text") || "";
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ""))) return; // single value: let the browser paste normally
    e.preventDefault();
    const grid = parseCsv(text, "\t");
    const gridEmpty = rows.every((row) => row.every((c) => String(c ?? "").trim() === ""));
    if (((r === 0 && k === 0) || gridEmpty) && grid.length > 1 && looksLikeHeaderRow(grid[0])) { pending = { grid, r, k }; status.clear(); drawAll(); return; }
    pasteData(grid, r, k); drawAll();
  }

  function drawGrid(res) {
    const badge = (i) => { const m = res.modes[i], bad = res.byRow[i]?.some((x) => x.level === "bad"), warn = res.byRow[i]?.some((x) => x.level === "warn");
      return h("span", { class: "mode " + (m || "empty"), title: m == null ? "Empty row — left out of the file" : m === "update" ? "Has a username: updates that user, or creates it with that username if it doesn't exist yet" : "No username: always creates a new user" }, m == null ? "Empty" : m === "update" ? "Update / create" : "Create new", bad ? " ⛔" : warn ? " ⚠" : ""); };
    const table = h("table", { class: "csvt" },
      h("thead", {}, h("tr", {}, h("th", {}, ""), columns.map((c) => h("th", {}, c)), h("th", {}, ""))),
      h("tbody", {}, rows.map((r, i) => h("tr", {},
        h("td", {}, badge(i)),
        columns.map((_, k) => { const inp = h("input", { class: "mono", value: r[k] ?? "", spellcheck: "false", "aria-label": `${columns[k]} row ${i + 1}` });
          inp.addEventListener("input", () => { r[k] = inp.value; if (importNote) { importNote = null; undoSnap = null; gridEl.querySelector(".impnote")?.remove(); } drawCheckAndOut(); });
          inp.addEventListener("paste", (e) => pasteInto(e, i, k)); return h("td", {}, inp); }),
        h("td", { class: "ra" },
          h("button", { class: "btn ic", title: "Duplicate row", onclick: () => { rows.splice(i + 1, 0, [...r]); drawAll(); } }, "⧉"),
          h("button", { class: "btn ic", title: "Delete row", onclick: () => { rows.splice(i, 1); if (!rows.length) rows.push(columns.map(() => "")); drawAll(); } }, "✕"))))));
    put(gridEl,
      h("div", { class: "head" }, h("span", { class: "label" }, `Rows (${rows.length})`), h("span", { class: "spacer" }),
        h("button", { class: "btn", title: "Add one row per username from a pasted list", onclick: () => { unOpen = !unOpen; keepNote = true; drawAll(); } }, unOpen ? "Close usernames" : "Add usernames…"),
        h("button", { class: "btn", onclick: () => { const fv = fillRow(); if (!fv) return; rows.push(fv); drawAll(); } }, "+ Add row")),
      unOpen ? h("div", {}, unTa, h("div", { class: "line", style: "margin-top:6px" },
        h("button", { class: "btn", onclick: doUsernames }, "Add as rows"), h("span", { class: "hint" }, "Adds a username column if there isn't one; duplicates are skipped"))) : null,
      columns.length ? h("div", { class: "line", style: "margin-top:6px;flex-wrap:wrap" }, h("span", { class: "hint" }, "Fill column"),
        h("select", { onchange: (e) => { fillCol = e.target.value; } }, [h("option", { value: "" }, "choose…"), ...columns.map((c) => { const o = h("option", { value: c }, c); if (c === fillCol) o.selected = true; return o; })]),
        h("span", { class: "hint" }, "with"), h("input", { class: "mono grow", value: fillVal, placeholder: "value (dates as yyyy-mm-dd)", spellcheck: "false", oninput: (e) => { fillVal = e.target.value; } }),
        h("label", { class: "opt", style: "margin:0" }, h("input", { type: "checkbox", checked: fillEmpty, onchange: (e) => { fillEmpty = e.target.checked; } }), h("span", {}, "only empty cells")),
        h("button", { class: "btn", onclick: doFill }, "Apply")) : null,
      pending ? h("div", { class: "banner warn", style: "margin-top:6px" }, h("div", {}, "The first row of what you pasted looks like column headers."),
        h("div", { class: "line", style: "margin-top:6px" },
          h("button", { class: "btn primary", onclick: () => { applyTable(gridToTable(pending.grid)); pending = null; drawAll(); } }, "Use as columns (replaces the grid)"),
          h("button", { class: "btn", onclick: () => { const { grid, r, k } = pending; pending = null; pasteData(grid, r, k); drawAll(); } }, "Paste as data"),
          h("button", { class: "btn", onclick: () => { pending = null; drawAll(); } }, "Cancel"))) : null,
      importNote ? h("div", { class: "impnote banner " + (importNote.ambiguous ? "warn" : "ok"), style: "margin-top:6px" },
        h("div", {}, importNote.text),
        importNote.ambiguous ? h("div", { style: "margin-top:4px" }, `${importNote.ambiguous} of them could also be ${importNote.order === "mdy" ? "dd/mm/yyyy" : "mm/dd/yyyy"} — check which your file uses.`) : null,
        h("div", { class: "line", style: "margin-top:6px" },
          h("button", { class: "btn", onclick: undoImport }, importNote.undoLabel || "Undo import"),
          importNote.redo.text && (importNote.ambiguous || importNote.order === "dmy") ? h("button", { class: "btn", onclick: () => reread(importNote.order === "mdy" ? "dmy" : "mdy") }, `Read dates as ${importNote.order === "mdy" ? "dd/mm/yyyy" : "mm/dd/yyyy"} instead`) : null)) : null,
      columns.length ? h("div", { class: "csvwrap" }, table) : h("div", { class: "hint" }, "Add a column to start."),
      h("div", { class: "hint", style: "margin-top:6px" }, "A row with a username updates that user (or creates it if it doesn't exist yet); a row without one creates a new user. Hover a badge for details."),
      h("div", { class: "hint", style: "margin-top:2px" }, "Type dates as yyyy-mm-dd — the file gets mm/dd/yyyy. Paste a block from Excel into any cell to fill several cells and rows."));
  }

  function drawCheck(res) {
    const lv = { bad: "⛔", warn: "⚠", info: "ℹ" }, order = { bad: 0, warn: 1, info: 2 };
    const list = [...res.issues].sort((a, b) => order[a.level] - order[b.level]);
    const shown = list.slice(0, 40);
    if (!list.length) { put(checkEl, h("div", { class: "line", style: "margin:0" }, h("span", { class: "banner ok", style: "margin:0;padding:3px 10px" }, "✓ No problems found"), h("span", { class: "spacer" }), h("span", { class: "hint" }, `${res.counts.update} with username · ${res.counts.create} without`))); return; }
    put(checkEl,
      h("div", { class: "head" }, h("span", { class: "label" }, "Checks"), h("span", { class: "spacer" }),
        h("span", { class: "hint" }, `${res.counts.update} with username · ${res.counts.create} without`)),
      list.length ? shown.map((i) => h("div", { class: "chk " + i.level }, `${lv[i.level]} `, i.row != null ? h("b", {}, `Row ${i.row + 1}: `) : null, i.text)) : h("div", { class: "banner ok" }, "✓ No problems found"),
      list.length > shown.length ? h("div", { class: "hint" }, `…and ${list.length - shown.length} more`) : null);
  }

  function drawOut() {
    fname.setPlaceholder(resolveFileName("", generatedName()));
    const csv = toCsv(columns, rows, { eol, bom }), lines = csv.split(/\r?\n/);
    const preview = lines.length > 40 ? lines.slice(0, 40).join("\n") + `\n… (${rows.length} data rows in total)` : csv;
    put(outEl,
      h("div", { class: "head" }, h("span", { class: "label" }, "CSV output")),
      h("pre", { style: "max-height:240px;overflow:auto;word-break:normal;white-space:pre" }, preview),
      fname.el,
      h("details", { class: "fopts", open: optsOpen ? "" : null, ontoggle: (e) => { optsOpen = e.target.open; } }, h("summary", {}, "File options"),
        h("div", { class: "line", style: "margin-top:6px" }, h("span", { class: "hint" }, "Line endings"),
          h("select", { onchange: (e) => { eol = e.target.value; drawOut(); } }, [["\r\n", "Windows (CRLF)"], ["\n", "Unix (LF)"]].map(([v, l]) => { const o = h("option", { value: v }, l); if (v === eol) o.selected = true; return o; })),
          h("label", { class: "opt", style: "margin:0" }, h("input", { type: "checkbox", checked: bom, onchange: (e) => { bom = e.target.checked; drawOut(); } }), h("span", {}, "UTF-8 BOM (for Excel)")))),
      h("div", { class: "hint", style: "margin-top:4px" }, "Copy uses LF line endings. Nothing leaves this window."));
  }
  function drawCheckAndOut() { const res = checkTable(columns, rows); drawCheck(res); drawOut(); refreshBadges(res); }
  function refreshBadges(res) {
    gridEl.querySelectorAll("tbody tr").forEach((tr, i) => { const b = tr.querySelector(".mode"); if (!b) return;
      const bad = res.byRow[i]?.some((x) => x.level === "bad"), warn = res.byRow[i]?.some((x) => x.level === "warn"), m = res.modes[i];
      b.className = "mode " + (m || "empty"); b.textContent = (m == null ? "Empty" : m === "update" ? "Update / create" : "Create new") + (bad ? " ⛔" : warn ? " ⚠" : ""); });
  }
  function drawAll() { if (!keepNote) { if (undoSnap) status.clear(); importNote = null; undoSnap = null; } keepNote = false; const res = checkTable(columns, rows); drawBar(); drawCols(); drawGrid(res); drawCheck(res); drawOut(); }

  const savedSets = createSavedList("saviynt-csv", "Saved column sets", loadSet);
  savedSets.onChange((texts) => { savedTexts = texts; if (colsEl.isConnected) drawCols(); });
  altArrowMove(colsEl, (rid, d) => moveCol(Number(rid), d, d < 0 ? "left" : "right"), ["ArrowLeft", "ArrowRight"]);
  // Dragging a file over the page shows a drop area across the columns and rows panels; dropping loads it into the import box (opened if closed).
  const dropZone = h("div", { class: "dropzone" }, h("div", { class: "big" }, "Drop CSV here"), h("div", { class: "hint" }, "It imports straight away, or asks whether to replace or add if the table already has rows"));
  const dropWrap = h("div", { class: "dropwrap" }, colsEl, gridEl, dropZone);
  let depth = 0;
  const isFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files") && root.offsetParent !== null;   // only while this view is showing
  const over = (on) => dropWrap.classList.toggle("over", on);
  document.addEventListener("dragenter", (e) => { if (isFiles(e)) { depth++; over(true); } });
  document.addEventListener("dragover", (e) => { if (isFiles(e)) e.preventDefault(); });
  document.addEventListener("dragleave", (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; over(false); } });
  document.addEventListener("drop", async (e) => { if (!isFiles(e)) return; e.preventDefault(); depth = 0; over(false); const f = e.dataTransfer.files[0]; if (f) await readFile(f); });
  root.append(barEl, dropWrap, checkEl, outEl);
  root.rail = { label: "My column sets", saved: [savedSets.el], saveCopy: (t, n) => savedSets.save(t, n), snippets: CSV_SNIPPETS.map((s) => ({ name: s.name, text: s.text, load: () => loadSet(s.text) })) };
  drawAll();
  return root;
}
