import { h } from "./builder.js";
import { createStatus } from "./status.js";
import { sqlList } from "./lib/lists.js";
import { send } from "./handoff.js";
import { sendMenu } from "./sendto.js";
import { chip } from "./chips.js";
import { OPS, EXCEL_ROWS, naturalCompare, decodeBytes, mergeParts, baseName, safeName, countBy, sortGroups, showValue, applyFilters, rowsFor, buildCsv, countsTable, guessColumns, MAX_COMBOS, cleanCombos, cleanComboName, makeCombo, resolveCombo, dedupeRows, columnValues, groupTree, sortTree, flattenTree, nodeKey, parentKeys } from "./lib/csvmerge.js";

const fmt = (n) => n.toLocaleString("en-AU");
const plural = (n, one, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;
const MAX_FILE = 200 * 1024 * 1024, MAX_TOTAL = 400 * 1024 * 1024, PAGE = 100, MAX_GROUPS = 3000;
const SORTS = [["n-1", "Count, high to low"], ["n1", "Count, low to high"], ["a1", "A to Z"], ["a-1", "Z to A"]];
const download = (name, text, type = "text/csv") => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

// Merge CSV: stack the parts of a Saviynt export (it splits at 50,000 lines), count the rows by one to three columns, filter, and export the lines behind a count.
export function createMergeCsvView() {
  let files = [], merged = { columns: [], rows: [], parts: [], bom: false, eol: "\r\n" };
  let cols = [], filters = [], sel = null, sort = { by: "n", dir: -1 }, page = 0, undoSnap = null;   // sel: { values } for a heading (a prefix of the columns) or a full combination
  let view = "grouped", collapsed = new Set(), totalsCol = false, filesOpen = false;
  let dedupe = { on: false, col: -1, keep: "first" }, deduped = { rows: [], removed: 0 }, copyCol = 0, copyUnique = false, copySql = false;
  let filtered = [], groups = [], tree = [], matching = [];
  const srcRows = () => (dedupe.on ? deduped.rows : merged.rows);   // every count, filter and export starts from these
  const runDedupe = () => { deduped = dedupe.on ? dedupeRows(merged.rows, dedupe.col, { keep: dedupe.keep }) : { rows: merged.rows, removed: 0 }; };
  const status = createStatus(), countStatus = createStatus(), rowsStatus = createStatus();
  const filesEl = h("div"), ctlEl = h("div", { class: "ctlbox" }), countEl = h("div"), filterEl = h("div"), rowsEl = h("div");
  const filterNote = h("span", { class: "hint" }), rowsNote = h("span", { class: "hint" });
  const base = () => baseName(files.map((f) => f.name));
  const isGrouped = () => cols.length >= 2 && view === "grouped";
  const selText = () => sel.values.map(showValue).join(" · ");
  const isSel = (values) => sel != null && nodeKey(sel.values) === nodeKey(values);
  const colName = (k) => merged.columns[k] || `(column ${k + 1})`;

  function compute() {
    runDedupe();
    filtered = applyFilters(srcRows(), filters);
    groups = cols.length ? sortGroups(countBy(filtered, cols), sort) : [];
    tree = cols.length >= 2 ? sortTree(groupTree(groups), sort) : [];
    if (sel != null && !groups.some((g) => sel.values.every((v, i) => g.values[i] === v))) sel = null;
    matching = sel != null ? rowsFor(filtered, cols.slice(0, sel.values.length), sel.values) : filtered;
  }
  function refresh() { compute(); drawFiles(); drawCtl(); drawCombos(); drawCount(); drawFilters(); drawRows(); drawChrome(); }
  function changed() { compute(); drawCount(); drawFilterNote(); drawRows(); }
  let timer; const changedSoon = () => { clearTimeout(timer); timer = setTimeout(changed, 200); };

  // ---- files ----
  async function addFiles(list) {
    const fresh = []; let total = files.reduce((s, f) => s + f.text.length, 0);
    for (const f of list) {
      if (files.some((x) => x.name === f.name) || fresh.some((x) => x.name === f.name)) { status.show(`${f.name} is already added`, { kind: "neu", ttl: 4000 }); continue; }
      if (f.size > MAX_FILE) { status.show(`${f.name} is over 200 MB, too large to read here.`, { kind: "bad" }); continue; }
      if (total + f.size > MAX_TOTAL) { status.show(`Stopped at ${f.name}: the files add up to more than 400 MB, which is too much for the browser to hold.`, { kind: "bad" }); break; }
      status.show(`Reading ${f.name}…`, { kind: "neu" }); await new Promise((r) => setTimeout(r));
      const bytes = new Uint8Array(await f.arrayBuffer()), d = decodeBytes(bytes);
      if (d.text.includes("\u0000") || (bytes[0] === 0x50 && bytes[1] === 0x4b)) { status.show(`${f.name} looks like a binary file (an Excel workbook, say), not a CSV. Save it as CSV first.`, { kind: "bad" }); continue; }
      if (!d.text.trim()) { status.show(`${f.name} is empty, so it was skipped`, { kind: "bad" }); continue; }
      total += d.text.length; fresh.push({ name: f.name, text: d.text, bom: d.bom, eol: d.eol, single: !/[,\t;]/.test(d.text.split(/\r?\n/, 1)[0]) });
    }
    if (!fresh.length) return;
    undoSnap = files; files = [...files, ...fresh]; await rebuild();
    status.show(`Added ${plural(fresh.length, "file")}: ${plural(merged.rows.length, "row")} in total`, { undo, ttl: 8000 });
  }
  // Big inputs are stacked in a worker so the page stays responsive; small ones are done here, as before.
  let worker = null, seq = 0;
  const BIG = 2e6;
  function mergeAsync(list) {
    if (list.reduce((n, f) => n + f.text.length, 0) < BIG) return Promise.resolve(mergeParts(list));
    try { worker ||= new Worker(new URL("./csvworker.js", import.meta.url), { type: "module" }); } catch { return Promise.resolve(mergeParts(list)); }
    return new Promise((res) => {
      const id = ++seq, w = worker, fallback = () => { w.removeEventListener("message", on); w.removeEventListener("error", bad); if (worker === w) worker = null; res(mergeParts(list)); };
      const on = (e) => { if (e.data.id !== id) return; w.removeEventListener("message", on); w.removeEventListener("error", bad); e.data.ok ? res(e.data.merged) : fallback(); };
      const bad = () => fallback();
      w.addEventListener("message", on); w.addEventListener("error", bad);
      w.postMessage({ id, files: list.map(({ name, text, bom, eol }) => ({ name, text, bom, eol })) });
    });
  }
  let rebuildSeq = 0;
  async function rebuild() {
    files = [...files].sort((a, b) => naturalCompare(a.name, b.name));
    const mine = ++rebuildSeq, big = files.reduce((n, f) => n + f.text.length, 0) >= BIG;
    if (big) status.show(`Reading ${plural(files.length, "file")}…`, { kind: "neu" });
    const m = await mergeAsync(files);
    if (mine !== rebuildSeq) return;   // a newer change replaced this one
    merged = m;
    const n = merged.columns.length; cols = cols.filter((k) => k < n); if (dedupe.col >= n) dedupe.col = -1; if (copyCol >= n) copyCol = 0; filters = filters.filter((f) => f.col < n);
    if (!cols.length && n) cols = guessColumns(merged.columns).slice(0, 3);
    sel = null; page = 0; refresh();
  }
  function undo() { if (!undoSnap) return; files = undoSnap; undoSnap = null; if (!files.length) { cols = []; filters = []; dedupe = { on: false, col: -1, keep: "first" }; } rebuild(); status.show("Undone", { kind: "neu", ttl: 2000 }); }
  function removeFile(name) { undoSnap = files; files = files.filter((f) => f.name !== name); if (!files.length) { cols = []; filters = []; } rebuild(); status.show(`Removed ${name}`, { undo, ttl: 8000 }); }
  function clearAll() { if (!files.length) return; undoSnap = files; files = []; cols = []; filters = []; rebuild(); status.show("Cleared all files", { undo, ttl: 8000 }); }

  const noteFor = (p, f) => {
    const bits = [];
    if (f && f.single) bits.push("only one column, check it is a CSV");
    if (p.empty) bits.push("empty");
    if (!p.repeated && !p.empty) bits.push(p.added.length ? `adds ${p.added.join(", ")}` : "columns in a different order");
    if (p.missing.length) bits.push(`no ${p.missing.join(", ")}`);
    if (p.ragged) bits.push(`${plural(p.ragged, "row")} with the wrong number of cells, fixed`);
    return bits.join("; ");
  };
  function dedupeLine() {
    const colSel = h("select", { "aria-label": "Remove duplicates by", disabled: !dedupe.on, onchange: (e) => { dedupe.col = +e.target.value; sel = null; page = 0; changed(); drawFiles(); } },
      [h("option", { value: -1 }, "whole row"), ...merged.columns.map((n, k) => { const o = h("option", { value: k }, n || `(column ${k + 1})`); if (k === dedupe.col) o.selected = true; return o; })]);
    const keepSel = h("select", { "aria-label": "Keep which duplicate", disabled: !dedupe.on, onchange: (e) => { dedupe.keep = e.target.value; sel = null; page = 0; changed(); drawFiles(); } },
      [["first", "keeping the first"], ["last", "keeping the last"]].map(([v, l]) => { const o = h("option", { value: v }, l); if (v === dedupe.keep) o.selected = true; return o; }));
    const box = h("input", { type: "checkbox", checked: dedupe.on, onchange: (e) => { dedupe.on = e.target.checked; sel = null; page = 0; changed(); drawFiles(); } });
    const what = dedupe.col >= 0 ? `duplicate ${colName(dedupe.col)} values` : "identical rows";
    return h("div", {}, h("div", { class: "line", style: "margin-top:8px" }, h("label", { class: "hint" }, box, dedupe.on ? " Remove duplicates by " : " Remove duplicates"), ...(dedupe.on ? [colSel, keepSel] : [])),
      dedupe.on ? h("div", { class: deduped.removed ? "chk warn" : "chk ok" }, deduped.removed ? `Removed ${plural(deduped.removed, "row")} (${what}), keeping the ${dedupe.keep} of each. ${fmt(deduped.rows.length)} remain.` : `No ${what} found.`) : null);
  }
  function drawFiles() {
    if (!files.length) {
      filesEl.replaceChildren(
        h("div", { class: "emptydrop", role: "button", tabindex: "0", "aria-label": "Add files", onclick: () => fileInput.click(), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); } } },
          h("div", { class: "big" }, "Drop CSV files here"), h("div", { class: "hint" }, "or click to choose them. Add every part of the export.")),
        h("ul", { class: "emptyhelp" },
          h("li", {}, "Saviynt splits exports at 50,000 lines. The parts are stacked into one table in file name order, with a single header."),
          h("li", {}, "Count rows by endpoint, task type or any columns, filter them, and remove duplicates."),
          h("li", {}, "Copy or download the rows behind any count, or a column as a SQL list.")),
        h("div", { class: "hint" }, "Your files stay in this browser. Nothing is uploaded.")); return; }
    const byName = new Map(merged.parts.map((p, i) => [files[i].name, p]));
    const rows = files.map((f) => { const p = byName.get(f.name), note = noteFor(p, f); return h("tr", {}, h("td", {}, f.name), h("td", { class: "num" }, fmt(p.rows)), h("td", { class: note ? "warnc" : "okc" }, note || "✓"), h("td", { class: "ra" }, h("button", { class: "btn ic", "aria-label": `Remove ${f.name}`, title: "Remove this file", onclick: () => removeFile(f.name) }, "×"))); });
    const differ = merged.parts.some((p) => !p.repeated && !p.empty), ragged = merged.parts.reduce((s, p) => s + p.ragged, 0), single = files.filter((f) => f.single);
    filesEl.replaceChildren(...[
      h("div", { class: "line", style: "margin-top:0" }, h("span", { class: "chk ok", style: "margin:0" }, `${plural(files.length, "file")} · ${plural(merged.rows.length, "row")} · ${plural(merged.columns.length, "column")}`),
        h("button", { class: "btn", "aria-expanded": String(filesOpen), onclick: () => { filesOpen = !filesOpen; drawFiles(); } }, filesOpen ? "Hide files" : "Show files")),
      filesOpen ? h("div", { class: "mscroll", style: "max-height:260px;margin-top:6px" }, h("table", { class: "csvt mtbl" }, h("thead", {}, h("tr", {}, h("th", {}, "File"), h("th", { class: "num" }, "Rows"), h("th", {}, "Notes"), h("th"))), h("tbody", {}, rows))) : null,
      dedupeLine(),
      single.length ? h("div", { class: "chk warn" }, `${single.map((f) => f.name).join(", ")} ${single.length === 1 ? "has" : "have"} only one column. Check ${single.length === 1 ? "it is" : "they are"} a CSV and not another kind of text file.`) : null,
      differ ? h("div", { class: "chk warn" }, "Some parts don't have the same columns as the first. They were matched by column name and any gaps left blank.") : null,
      ragged ? h("div", { class: "chk warn" }, `${plural(ragged, "row")} had too few or too many cells and was padded or trimmed to fit.`) : null,
      merged.rows.length > EXCEL_ROWS ? h("div", { class: "chk warn" }, `That is more rows than Excel can open (${fmt(EXCEL_ROWS)}). Count and filter here, then export just the rows you need.`) : null].filter(Boolean));
  }

  // ---- saved setups ----
  let combos = [], comboPick = "", form = null;   // form: null, or { mode: "save" | "rename", replace: false }
  const comboEl = h("div", { style: "margin-top:8px" });
  const loadCombos = () => { try { chrome.storage.local.get("mergeCombos").then((r) => { combos = cleanCombos(r.mergeCombos); drawCombos(); }).catch(() => {}); } catch {} };
  const storeCombos = async () => { try { await chrome.storage.local.set({ mergeCombos: combos }); } catch {} };
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.mergeCombos) { combos = cleanCombos(ch.mergeCombos.newValue); drawCombos(); } }); } catch {}
  const state = () => ({ cols, sort, view, totals: totalsCol, filters, dedupe, copyCol, copyUnique, copySql });
  function applyCombo(c) {
    const r = resolveCombo(c, merged.columns);
    cols = r.cols; sort = r.sort; view = r.view; totalsCol = r.totals; collapsed = new Set(); sel = null; page = 0;
    if (r.filters) filters = r.filters;
    if (r.dedupe) dedupe = r.dedupe;
    if (r.copy) { copyCol = r.copy.col; copyUnique = r.copy.unique; copySql = r.copy.sql; }
    refresh();
    if (r.missing.length) status.show(`Applied "${c.name}", but ${r.missing.map((x) => `"${x}"`).join(", ")} ${r.missing.length === 1 ? "isn't" : "aren't"} in these files, so ${r.missing.length === 1 ? "it was" : "they were"} skipped`, { kind: "bad", ttl: 9000 });
    else status.show(`Applied "${c.name}"`, { kind: "neu", ttl: 3000 });
  }
  function drawCombos() {
    const cur = combos.find((c) => c.name === comboPick);
    const pickSel = h("select", { "aria-label": "Saved setups", onchange: (e) => { comboPick = e.target.value; form = null; const c = combos.find((x) => x.name === comboPick); if (c) applyCombo(c); else drawCombos(); } },
      [h("option", { value: "" }, combos.length ? "Choose a saved setup…" : "No saved setups yet"), ...combos.map((c) => { const o = h("option", { value: c.name }, c.name); if (c.name === comboPick) o.selected = true; return o; })]);
    const line = h("div", { class: "line" }, h("span", { class: "hint ctll" }, "Saved"), pickSel,
      h("button", { class: "btn", disabled: !cols.length, onclick: () => { form = { mode: "save", replace: false }; drawCombos(); comboEl.querySelector("input[type=text]")?.focus(); } }, "Save current…"),
      cur ? h("button", { class: "btn", onclick: () => { form = { mode: "rename", replace: false }; drawCombos(); comboEl.querySelector("input[type=text]")?.focus(); } }, "Rename") : null,
      cur ? h("button", { class: "btn", onclick: async () => { combos = combos.filter((c) => c !== cur); comboPick = ""; form = null; drawCombos(); await storeCombos(); status.show(`Deleted "${cur.name}"`, { kind: "neu", ttl: 3000 }); } }, "Delete") : null);
    comboEl.replaceChildren(...[line, form ? comboForm(cur) : null].filter(Boolean));
  }
  function comboForm(cur) {
    const rename = form.mode === "rename", inc = { filters: false, dedupe: false, copy: false };
    const name = h("input", { type: "text", maxlength: 40, "aria-label": "Setup name", placeholder: "Name, e.g. Task export: endpoint × task type", value: rename ? cur.name : "", style: "min-width:260px" });
    const note = h("span", { class: "hint" }), go = h("button", { class: "btn pri" }, rename ? "Rename" : "Save");
    const tick = (label, k, on) => h("label", { class: "hint" }, h("input", { type: "checkbox", disabled: !on, onchange: (e) => { inc[k] = e.target.checked; } }), ` ${label}`);
    const done = async () => {
      const nm = cleanComboName(name.value); if (!nm) { note.textContent = "Give it a name."; return; }
      const clash = combos.find((c) => c.name.toLowerCase() === nm.toLowerCase() && c !== (rename ? cur : null));
      if (clash && !form.replace) { form.replace = true; go.textContent = `Replace "${clash.name}"`; note.textContent = "That name is already used."; return; }
      if (rename) { const upd = { ...cur, name: nm }; combos = combos.filter((c) => c !== clash); combos[combos.indexOf(cur)] = upd; comboPick = nm }
      else { const c = makeCombo(nm, state(), merged.columns, inc); if (!c) return; if (clash) combos = combos.filter((x) => x !== clash); else if (combos.length >= MAX_COMBOS) { note.textContent = `You can keep up to ${MAX_COMBOS} setups. Delete one first.`; return; } combos.push(c); comboPick = c.name; }
      form = null; drawCombos(); await storeCombos(); status.show(`Saved "${nm}"`, { kind: "neu", ttl: 3000 });
    };
    go.onclick = done; name.onkeydown = (e) => { if (e.key === "Enter") done(); else if (e.key === "Escape") { form = null; drawCombos(); } };
    name.oninput = () => { if (form.replace) { form.replace = false; go.textContent = rename ? "Rename" : "Save"; note.textContent = ""; } };
    return h("div", { class: "line", style: "flex-wrap:wrap" }, name, go, h("button", { class: "btn", onclick: () => { form = null; drawCombos(); } }, "Cancel"),
      rename ? null : h("span", { class: "hint", style: "margin-left:6px" }, "Also keep:"),
      rename ? null : tick("filters", "filters", filters.length > 0), rename ? null : tick("remove duplicates", "dedupe", dedupe.on), rename ? null : tick("copy-column settings", "copy", true), note);
  }

  // ---- count by ----
  const resort = () => { groups = sortGroups(groups, sort); tree = cols.length >= 2 ? sortTree(groupTree(groups), sort) : []; drawCtl(); drawCount(); };
  function drawCtl() {
    const c = merged.columns, chosen = () => sels.map((s) => +s.value).filter((k, i, a) => k >= 0 && a.indexOf(k) === i);
    const sels = [0, 1, 2].map((i) => h("select", { "aria-label": `Count by column ${i + 1}`, onchange: () => { comboPick = ""; cols = chosen(); sel = null; collapsed = new Set(); sort = { by: "n", dir: -1 }; page = 0; refresh(); } },
      [h("option", { value: -1 }, "(none)"), ...c.map((n, k) => { const o = h("option", { value: k }, n || `(column ${k + 1})`); if (k === cols[i]) o.selected = true; return o; })]));
    const cur = (sort.by === "n" ? "n" : "a") + sort.dir;
    const sortSel = h("select", { "aria-label": "Sort order", onchange: (e) => { const v = e.target.value; sort = v[0] === "n" ? { by: "n", dir: +v.slice(1) } : { by: sort.by === "n" ? 0 : sort.by, dir: +v.slice(1) }; resort(); } },
      SORTS.map(([v, l]) => { const o = h("option", { value: v }, l); if (v === cur) o.selected = true; return o; }));
    const several = cols.length >= 2;
    ctlEl.replaceChildren(
      h("div", { class: "line" }, h("span", { class: "hint ctll" }, "Count rows by"), sels[0], h("span", { class: "hint" }, "and"), sels[1], h("span", { class: "hint" }, "and"), sels[2]),
      h("div", { class: "line" }, h("span", { class: "hint ctll" }, "Sort"), sortSel,
        several ? h("div", { class: "segmented", role: "group", "aria-label": "View", style: "margin-left:8px" }, [["grouped", "Grouped"], ["flat", "Flat"]].map(([v, l]) => h("button", { class: view === v ? "on" : "", "aria-pressed": String(view === v), onclick: () => { view = v; drawCtl(); drawCount(); } }, l))) : null,
        isGrouped() ? h("button", { class: "btn", onclick: () => { collapsed = new Set(); drawCount(); } }, "Expand all") : null,
        isGrouped() ? h("button", { class: "btn", onclick: () => { collapsed = new Set(parentKeys(tree)); drawCount(); } }, "Collapse all") : null,
        null));
  }
  const arrow = (by) => (sort.by === by ? (sort.dir < 0 ? " ▼" : " ▲") : " ⇅");
  const selBar = h("div", { class: "line selbar", hidden: true });
  function drawSelBar() {
    selBar.hidden = sel == null; if (sel == null) { selBar.replaceChildren(); return; }
    selBar.replaceChildren(h("span", {}, h("b", {}, plural(matching.length, "row")), ` selected: ${selText()}`), h("span", { class: "spacer" }),
      h("button", { class: "btn", onclick: () => rowsPanel.scrollIntoView({ behavior: "smooth", block: "start" }) }, "View rows ↓"), h("button", { class: "btn", onclick: () => clearSel.click() }, "Clear"));
  }
  const markSel = () => { countEl.querySelectorAll("tr.pick").forEach((tr) => tr.classList.toggle("on", sel != null && tr.dataset.key === nodeKey(sel.values))); drawSelBar(); };
  function pick(values) { sel = isSel(values) ? null : { values }; page = 0; matching = sel != null ? rowsFor(filtered, cols.slice(0, sel.values.length), sel.values) : filtered; markSel(); drawRows(); }
  function drawCount() {
    const grouped = isGrouped(); copyCounts.hidden = dlCounts.hidden = !groups.length;
    if (!cols.length) { countEl.replaceChildren(h("div", { class: "hint" }, "Pick one to three columns, for example the endpoint and the task type, to count each combination.")); return; }
    if (!filtered.length) { countEl.replaceChildren(h("div", { class: "chk warn" }, "No rows match the filters.")); return; }
    const total = filtered.length, pct = (n) => (total ? (n / total * 100).toFixed(1) : "0.0") + "%";
    const sortBy = (by, first) => () => { sort = sort.by === by ? { by, dir: -sort.dir } : { by, dir: first }; resort(); };
    const onKey = (values, node) => (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(values); }
      else if (node && node.children.length && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); const key = nodeKey(values), isOpen = !collapsed.has(key); if (e.key === "ArrowRight" && !isOpen) collapsed.delete(key); else if (e.key === "ArrowLeft" && isOpen) collapsed.add(key); else return; drawCount(); countEl.querySelector(`tr[data-key="${CSS.escape(key)}"]`)?.focus(); }
    };
    let head, body, cap;
    if (grouped) {
      const vis = flattenTree(tree, collapsed), shown = vis.slice(0, MAX_GROUPS); cap = vis.length > MAX_GROUPS;
      head = h("tr", {}, h("th", { class: "sortable", onclick: sortBy(sort.by === "n" ? 0 : sort.by, 1), title: "Sort A to Z, then Z to A" }, cols.map(colName).join(" › ") + (sort.by === "n" ? " ⇅" : arrow(sort.by))), h("th", { class: "sortable num", onclick: sortBy("n", -1), title: "Sort by count" }, "Count" + arrow("n")), h("th", { class: "num" }, "%"));
      body = shown.map((x) => { const key = nodeKey(x.values), open = !collapsed.has(key);
        return h("tr", { class: `pick lv${x.level}` + (isSel(x.values) ? " on" : ""), tabindex: "0", "data-key": key, "aria-expanded": x.children.length ? String(open) : null, onclick: () => pick(x.values), onkeydown: onKey(x.values, x) },
          h("td", { class: x.label === "" ? "blank" : "", style: `padding-left:${8 + x.level * 22}px` },
            x.children.length ? h("button", { class: "mtgl", tabindex: "-1", "aria-expanded": String(open), "aria-label": `${open ? "Collapse" : "Expand"} ${showValue(x.label)}`, onclick: (e) => { e.stopPropagation(); if (open) collapsed.add(key); else collapsed.delete(key); drawCount(); } }, open ? "▾" : "▸") : h("span", { class: "mtgl sp" }), showValue(x.label)),
          h("td", { class: "num" }, fmt(x.n)), h("td", { class: "num" }, pct(x.n))); });
    } else {
      const shown = groups.slice(0, MAX_GROUPS); cap = groups.length > MAX_GROUPS;
      head = h("tr", {}, cols.map((k, i) => h("th", { class: "sortable", onclick: sortBy(i, 1), title: "Sort by this column" }, colName(k) + arrow(i))), h("th", { class: "sortable num", onclick: sortBy("n", -1), title: "Sort by count" }, "Count" + arrow("n")), h("th", { class: "num" }, "%"));
      body = shown.map((g) => h("tr", { class: "pick" + (isSel(g.values) ? " on" : ""), tabindex: "0", "data-key": nodeKey(g.values), onclick: () => pick(g.values), onkeydown: onKey(g.values) },
        g.values.map((v) => h("td", { class: v === "" ? "blank" : "" }, showValue(v))), h("td", { class: "num" }, fmt(g.n)), h("td", { class: "num" }, pct(g.n))));
    }
    const foot = h("tr", { class: "tot" }, h("td", { colspan: grouped ? 1 : cols.length }, "Total"), h("td", { class: "num" }, fmt(total)), h("td", { class: "num" }, "100%"));
    countEl.replaceChildren(
      h("div", { class: "mscroll", style: "max-height:420px" }, h("table", { class: "csvt mtbl" }, h("thead", {}, head), h("tbody", {}, body), h("tfoot", {}, foot))),
      h("div", { class: "hint", style: "margin-top:4px" }, `${plural(groups.length, "combination")}${cap ? ` (showing the first ${fmt(MAX_GROUPS)} rows)` : ""}. Click a ${grouped ? "heading or a row" : "row"} to select its rows, and click it again to clear.`));
    drawSelBar();
  }
  // Copy and Download follow the order on screen and stay flat, so they sort and filter properly in a sheet.
  const countsOf = (tab) => countsTable(merged.columns, cols, isGrouped() ? flattenTree(tree).filter((x) => !x.children.length).map((x) => ({ values: x.values, n: x.n })) : groups, { tab });
  const copyCounts = h("button", { class: "btn pri", onclick: async () => { await navigator.clipboard.writeText(countsOf(true)); countStatus.show(`✓ Copied ${plural(groups.length, "row")}`, { ttl: 2500 }); } }, "Copy counts");
  const dlCounts = h("button", { class: "btn", onclick: () => { const t = countsOf(false); download(`${base()}-counts.csv`, buildCsv(t.head, t.body, { eol: merged.eol, bom: merged.bom })); countStatus.show("✓ Downloaded", { ttl: 2500 }); } }, "Download counts");

  // ---- filter ----
  function drawFilterNote() { filterNote.textContent = filters.length ? `${fmt(filtered.length)} of ${fmt(srcRows().length)} rows match` : ""; }
  function drawFilters() {
    const c = merged.columns;
    const row = (f, i) => h("div", { class: "line" },
      h("select", { "aria-label": "Filter column", onchange: (e) => { f.col = +e.target.value; changed(); } }, c.map((n, k) => { const o = h("option", { value: k }, n || `(column ${k + 1})`); if (k === f.col) o.selected = true; return o; })),
      h("select", { "aria-label": "Filter test", onchange: (e) => { f.op = e.target.value; drawFilters(); changed(); } }, OPS.map(([v, l]) => { const o = h("option", { value: v }, l); if (v === f.op) o.selected = true; return o; })),
      f.op === "blank" || f.op === "notblank" ? null : h("input", { class: "grow", value: f.value, placeholder: "value", spellcheck: "false", "aria-label": "Filter value", oninput: (e) => { f.value = e.target.value; changedSoon(); } }),
      h("button", { class: "btn ic", "aria-label": "Remove filter", title: "Remove this filter", onclick: () => { filters.splice(i, 1); drawFilters(); changed(); } }, "×"));
    filterEl.replaceChildren(...(filters.length ? filters.map(row) : [h("div", { class: "hint" }, "No filters. Everything is counted.")]));
    drawFilterNote();
  }

  // ---- matching lines ----
  // The table can be narrowed by a search and by hiding columns. Copy and Download use what is shown.
  let shown = [], search = "", hiddenCols = new Set(), colKey = "";
  const visCols = () => merged.columns.map((_, k) => k).filter((k) => !hiddenCols.has(k));
  function applySearch() {
    const q = search.trim().toLowerCase(), vis = visCols();
    shown = !q ? matching : matching.filter((r) => vis.some((k) => String(r[k] ?? "").toLowerCase().includes(q)));
  }
  const csvOf = (rows) => { const v = visCols(); return v.length === merged.columns.length ? buildCsv(merged.columns, rows, { eol: merged.eol, bom: merged.bom }) : buildCsv(v.map((k) => merged.columns[k]), rows.map((r) => v.map((k) => r[k] ?? "")), { eol: merged.eol, bom: merged.bom }); };
  const rowsName = () => (sel != null ? `${base()}-${safeName(sel.values.map(showValue).join(" "))}.csv` : filters.length ? `${base()}-filtered.csv` : `${base()}-merged.csv`);
  const clearSel = h("button", { class: "btn", onclick: () => { sel = null; page = 0; compute(); markSel(); drawRows(); } }, "Clear selection");
  const copyRows = h("button", { class: "btn pri", onclick: async () => { await navigator.clipboard.writeText(csvOf(shown)); rowsStatus.show(`✓ Copied ${plural(shown.length, "row")}`, { ttl: 2500 }); } }, "Copy");
  const dlRows = h("button", { class: "btn", onclick: () => { download(rowsName(), csvOf(shown)); rowsStatus.show(`✓ Downloaded ${plural(shown.length, "row")}`, { ttl: 2500 }); } }, "Download");
  // Copy or download the values of one column from the lines shown, one per line (blank values skipped).
  const colBar = h("div", { class: "line", style: "margin:8px 0 0" });
  const valuesOf = () => columnValues(shown, copyCol, { unique: copyUnique || copySql });
  const valuesText = () => (copySql ? sqlList(valuesOf(), { dedupe: false }).text : valuesOf().join("\n"));
  function drawColBar() {
    if (!shown.length) { colBar.replaceChildren(); colBar.hidden = true; return; } colBar.hidden = false;
    const colSel = h("select", { "aria-label": "Column to copy", onchange: (e) => { copyCol = +e.target.value; } }, merged.columns.map((n, k) => { const o = h("option", { value: k }, n || `(column ${k + 1})`); if (k === copyCol) o.selected = true; return o; }));
    colBar.replaceChildren(h("span", { class: "hint" }, "Values of"), colSel, chip("Unique only", copyUnique, (v) => { copyUnique = v; }),
      chip("As SQL list", copySql, (v) => { copySql = v; }, { title: "Quoted, comma-separated and in brackets, for an IN (...) clause. Duplicates are removed." }),
      sendMenu(() => valuesOf().join("\n"), { self: "tools-merge-csv", status: rowsStatus, left: true }),
      h("button", { class: "btn", onclick: () => { const v = valuesOf(); download(`${base()}-${safeName(colName(copyCol))}${copySql ? "-sql" : ""}.txt`, valuesText() + "\n", "text/plain"); rowsStatus.show(`✓ Downloaded ${plural(v.length, "value")}`, { ttl: 3000 }); } }, "Download list"),
      h("button", { class: "btn pri", onclick: async () => { const v = valuesOf(); await navigator.clipboard.writeText(valuesText()); rowsStatus.show(`✓ Copied ${plural(v.length, "value")}${copySql ? " as a SQL list" : ""}${copyUnique || copySql ? "" : ` (${plural(new Set(v.map((x) => x.toLowerCase())).size, "unique value")})`}`, { ttl: 3500 }); } }, "Copy values"));
  }
  const searchIn = h("input", { type: "search", class: "grow", placeholder: "Search the columns shown", "aria-label": "Search the matching rows", spellcheck: "false", oninput: (e) => { search = e.target.value; page = 0; drawRows(); } });
  // Right-click (or the menu key) on a column heading: copy or send that column's values.
  let ctxMenu = null;
  const clip = (t, n) => (String(t).length > n ? String(t).slice(0, n) + "…" : String(t));
  const closeCtx = () => { if (ctxMenu) { ctxMenu.remove(); ctxMenu = null; } };
  function colCtx(ev, k) {
    ev.preventDefault(); closeCtx();
    const name = merged.columns[k] || `(column ${k + 1})`, vals = (unique) => columnValues(shown, k, { unique });
    const item = (label, fn) => h("button", { type: "button", role: "menuitem", onclick: () => { closeCtx(); fn(); } }, label);
    const copy = async (text, what) => { await navigator.clipboard.writeText(text); rowsStatus.show(`✓ Copied ${what}`, { ttl: 3500 }); };
    const menu = h("div", { class: "menu ctxmenu", role: "menu", "aria-label": `Column ${name}`, style: `position:fixed;left:${Math.min(ev.clientX || 20, innerWidth - 250)}px;top:${Math.min(ev.clientY || 20, innerHeight - 230)}px` },
      h("div", { class: "mhd", style: "padding:4px 10px;color:var(--accent-text);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em" }, clip(name, 28)),
      item("Copy values", () => copy(vals(false).join("\n"), plural(vals(false).length, "value"))),
      item("Copy unique values", () => copy(vals(true).join("\n"), plural(vals(true).length, "unique value"))),
      item("Copy as SQL list", () => copy(sqlList(vals(true), { dedupe: false }).text, `${plural(vals(true).length, "unique value")} as a SQL list`)),
      item("Send to Workflows", () => { const v = vals(false); if (!v.length) return; send("workflows-input", v.join("\n")); location.hash = "tools-workflows"; }),
      item("Send to Lists", () => { const v = vals(false); if (!v.length) return; send("lists-a", v.join("\n")); location.hash = "tools-lists"; }),
      visCols().length > 1 ? item("Hide this column", () => { hiddenCols.add(k); page = 0; drawColMenu(); drawRows(); }) : null);
    document.body.append(menu); ctxMenu = menu; menu.querySelector("button")?.focus();
    menu.addEventListener("keydown", (e) => { const b = [...menu.querySelectorAll("button")], i = b.indexOf(document.activeElement); if (e.key === "Escape") { closeCtx(); } else if (e.key === "ArrowDown") { e.preventDefault(); b[(i + 1) % b.length].focus(); } else if (e.key === "ArrowUp") { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); } });
  }
  document.addEventListener("mousedown", (e) => { if (ctxMenu && !ctxMenu.contains(e.target)) closeCtx(); });
  addEventListener("blur", closeCtx); addEventListener("resize", closeCtx); addEventListener("hashchange", closeCtx);
  const colMenu = h("details", { class: "colmenu" });
  const viewBar = h("div", { class: "line", style: "margin:8px 0 0" }, searchIn, colMenu);
  document.addEventListener("click", (e) => { if (colMenu.open && !e.composedPath().includes(colMenu)) colMenu.open = false; });
  colMenu.addEventListener("keydown", (e) => { if (e.key === "Escape" && colMenu.open) { colMenu.open = false; e.stopPropagation(); colMenu.querySelector("summary").focus(); } });
  function drawColMenu() {
    const wasOpen = colMenu.open;
    const box = (n, k) => h("label", { class: "colopt" }, h("input", { type: "checkbox", checked: !hiddenCols.has(k), onchange: (e) => { if (e.target.checked) hiddenCols.delete(k); else hiddenCols.add(k); if (!visCols().length) { hiddenCols.delete(k); e.target.checked = true; } page = 0; drawRows(); } }), " ", n || `(column ${k + 1})`);
    colMenu.replaceChildren(h("summary", { class: "btn", title: "Choose which columns the table shows. Copy and Download use the columns shown." }),
      h("div", { class: "colpop" },
        h("div", { class: "line", style: "margin:0 0 6px" }, h("button", { class: "btn", onclick: () => { hiddenCols.clear(); drawColMenu(); drawRows(); } }, "Show all"), h("button", { class: "btn", title: "Keep only the first column", onclick: () => { hiddenCols = new Set(merged.columns.map((_, k) => k).slice(1)); drawColMenu(); drawRows(); } }, "Only first")),
        h("div", { class: "colscroll" }, merged.columns.map(box))));
    colMenu.open = wasOpen;
  }
  const drawColLabel = () => { const all = merged.columns.length, vis = visCols().length, sm = colMenu.querySelector("summary"); if (sm) sm.textContent = vis === all ? "Columns" : `Columns (${vis} of ${all})`; };
  function drawRows() {
    const key = merged.columns.join("\u0000"); if (key !== colKey) { colKey = key; hiddenCols = new Set(); search = ""; searchIn.value = ""; drawColMenu(); }
    applySearch(); drawColLabel(); viewBar.hidden = !matching.length;
    const n = shown.length, pages = Math.max(1, Math.ceil(n / PAGE)); page = Math.min(page, pages - 1);
    clearSel.hidden = sel == null; copyRows.hidden = dlRows.hidden = !n; drawColBar();
    rowsNote.textContent = plural(n, "row") + (search.trim() ? ` of ${fmt(matching.length)} match the search` : "") + (hiddenCols.size ? ` · ${visCols().length} of ${merged.columns.length} columns` : "") + (sel != null ? ` · ${selText()}` : filters.length ? " · filtered" : "");
    if (!n) { rowsEl.replaceChildren(h("div", { class: "hint" }, search.trim() ? "No rows match the search." : merged.rows.length ? "No rows to show." : "")); return; }
    const from = page * PAGE, slice = shown.slice(from, from + PAGE), vis = visCols();
    const cell = (v) => h("td", { title: v.length > 40 ? v : null }, v);
    rowsEl.replaceChildren(
      h("div", { class: "mscroll", style: "max-height:420px" }, h("table", { class: "csvt mtbl" }, h("thead", {}, h("tr", {}, vis.map((k) => h("th", { tabindex: "0", title: "Right-click for column options", oncontextmenu: (e) => colCtx(e, k) }, merged.columns[k] || `(column ${k + 1})`)))), h("tbody", {}, slice.map((r) => h("tr", {}, vis.map((k) => cell(r[k] ?? ""))))))),
      h("div", { class: "line", style: "margin:6px 0 0" },
        h("button", { class: "btn", disabled: page === 0, onclick: () => { page--; drawRows(); } }, "Previous"), h("span", { class: "hint" }, `Rows ${fmt(from + 1)} to ${fmt(from + slice.length)} of ${fmt(n)}`),
        h("button", { class: "btn", disabled: page >= pages - 1, onclick: () => { page++; drawRows(); } }, "Next")),
      h("div", { class: "hint", style: "margin:4px 0 0" }, "Tip: right-click a column heading to copy its values, send them to Lists or Workflows, or hide the column."));
  }

  // ---- layout ----
  const fileInput = h("input", { type: "file", multiple: true, accept: ".csv,.txt,.tsv,text/csv,text/plain", style: "display:none", onchange: async (e) => { await addFiles([...e.target.files]); e.target.value = ""; } });
  const dropZone = h("div", { class: "dropzone" }, h("div", { class: "big" }, "Drop the files here"), h("div", { class: "hint" }, "They are added to the list and stacked"));
  const filesPanel = h("div", { class: "panel dropwrap" }, h("div", { class: "head" }, h("span", { class: "label" }, "Files")), filesEl, dropZone);
  const countPanel = h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Count by"), h("span", { class: "spacer" }), countStatus.el, dlCounts, copyCounts), comboEl, ctlEl, h("div", { style: "margin-top:8px" }, countEl), selBar);
  const filterPanel = h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Filter"), filterNote, h("span", { class: "spacer" }),
    h("button", { class: "btn", onclick: () => { filters.push({ col: cols[0] ?? 0, op: "is", value: "" }); drawFilters(); filterEl.querySelector("input")?.focus(); } }, "+ Add filter")), filterEl);
  const rowsPanel = h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Matching rows"), rowsNote, h("span", { class: "spacer" }), rowsStatus.el, clearSel, dlRows, copyRows), viewBar, colBar, rowsEl);
  const addBtn = h("button", { class: "btn", onclick: () => fileInput.click() }, "Add files…");
  const clearBtn = h("button", { class: "btn", onclick: clearAll }, "Clear all");
  const dlMerged = h("button", { class: "btn pri", title: "All rows from every file in one CSV (without duplicates when that is on)", onclick: () => { const r = srcRows(); download(`${base()}-merged.csv`, csvOf(r)); status.show(`✓ Downloaded ${plural(r.length, "row")}`, { ttl: 3000 }); } }, "Download merged");
  function drawChrome() { const has = files.length > 0; [countPanel, filterPanel, rowsPanel].forEach((p) => { p.hidden = !has; }); clearBtn.hidden = dlMerged.hidden = !has; }

  const root = h("div", {}, filesPanel, countPanel, filterPanel, rowsPanel);
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, addBtn, clearBtn, status.el, h("span", { class: "spacer" }), dlMerged, fileInput);
  let depth = 0;
  const isFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files") && root.offsetParent !== null;   // only while this view is showing
  const over = (on) => filesPanel.classList.toggle("over", on);
  document.addEventListener("dragenter", (e) => { if (isFiles(e)) { depth++; over(true); } });
  document.addEventListener("dragover", (e) => { if (isFiles(e)) e.preventDefault(); });
  document.addEventListener("dragleave", (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; over(false); } });
  document.addEventListener("drop", async (e) => { if (!isFiles(e)) return; e.preventDefault(); depth = 0; over(false); await addFiles([...e.dataTransfer.files]); });
  loadCombos(); drawCombos();
  refresh();
  return root;
}
