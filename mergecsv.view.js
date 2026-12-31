import { h } from "./builder.js";
import { createStatus } from "./status.js";
import { OPS, EXCEL_ROWS, naturalCompare, decodeBytes, mergeParts, baseName, safeName, countBy, sortGroups, showValue, applyFilters, rowsFor, buildCsv, countsTable, guessColumns } from "./lib/csvmerge.js";

const fmt = (n) => n.toLocaleString("en-AU");
const plural = (n, one, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;
const MAX_FILE = 200 * 1024 * 1024, MAX_TOTAL = 400 * 1024 * 1024, PAGE = 100, MAX_GROUPS = 1000;
const download = (name, text) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

// Merge CSV: stack the parts of a Saviynt export (it splits at 50,000 lines), count the rows by one to three columns, filter, and export the lines behind a count.
export function createMergeCsvView() {
  let files = [], merged = { columns: [], rows: [], parts: [], bom: false, eol: "\r\n" };
  let cols = [], filters = [], sel = null, sort = { by: "n", dir: -1 }, page = 0, undoSnap = null;
  let filtered = [], groups = [], matching = [];
  const status = createStatus(), countStatus = createStatus(), rowsStatus = createStatus();
  const filesEl = h("div"), ctlEl = h("div", { class: "line" }), countEl = h("div"), filterEl = h("div"), rowsEl = h("div");
  const filterNote = h("span", { class: "hint" }), rowsNote = h("span", { class: "hint" });
  const base = () => baseName(files.map((f) => f.name));
  const selValues = () => (sel == null ? null : sel.split("\u0001"));
  const colName = (k) => merged.columns[k] || `(column ${k + 1})`;

  function compute() {
    filtered = applyFilters(merged.rows, filters);
    groups = cols.length ? sortGroups(countBy(filtered, cols), sort) : [];
    if (sel != null && !groups.some((g) => g.key === sel)) sel = null;
    matching = sel != null ? rowsFor(filtered, cols, selValues()) : filtered;
  }
  function refresh() { compute(); drawFiles(); drawCtl(); drawCount(); drawFilters(); drawRows(); drawChrome(); }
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
      const d = decodeBytes(new Uint8Array(await f.arrayBuffer())); total += d.text.length; fresh.push({ name: f.name, text: d.text, bom: d.bom, eol: d.eol });
    }
    if (!fresh.length) return;
    undoSnap = files; files = [...files, ...fresh]; rebuild();
    status.show(`Added ${plural(fresh.length, "file")}: ${plural(merged.rows.length, "row")} in total`, { undo, ttl: 8000 });
  }
  function rebuild() {
    files = [...files].sort((a, b) => naturalCompare(a.name, b.name));
    merged = mergeParts(files);
    const n = merged.columns.length; cols = cols.filter((k) => k < n); filters = filters.filter((f) => f.col < n);
    if (!cols.length && n) cols = guessColumns(merged.columns).slice(0, 3);
    sel = null; page = 0; refresh();
  }
  function undo() { if (!undoSnap) return; files = undoSnap; undoSnap = null; if (!files.length) { cols = []; filters = []; } rebuild(); status.show("Undone", { kind: "neu", ttl: 2000 }); }
  function removeFile(name) { undoSnap = files; files = files.filter((f) => f.name !== name); if (!files.length) { cols = []; filters = []; } rebuild(); status.show(`Removed ${name}`, { undo, ttl: 8000 }); }
  function clearAll() { if (!files.length) return; undoSnap = files; files = []; cols = []; filters = []; rebuild(); status.show("Cleared all files", { undo, ttl: 8000 }); }

  const noteFor = (p) => {
    const bits = [];
    if (p.empty) bits.push("empty");
    if (!p.repeated && !p.empty) bits.push(p.added.length ? `adds ${p.added.join(", ")}` : "columns in a different order");
    if (p.missing.length) bits.push(`no ${p.missing.join(", ")}`);
    if (p.ragged) bits.push(`${plural(p.ragged, "row")} with the wrong number of cells, fixed`);
    return bits.join("; ");
  };
  function drawFiles() {
    if (!files.length) { filesEl.replaceChildren(h("div", { class: "hint" }, "Saviynt splits exports at 50,000 lines. Add every part (or drop them all here) and they are stacked into one table, in file name order, with a single header."),
      h("div", { class: "line", style: "margin-top:8px" }, h("button", { class: "btn pri", onclick: () => fileInput.click() }, "Add files…"))); return; }
    const byName = new Map(merged.parts.map((p, i) => [files[i].name, p]));
    const rows = files.map((f) => { const p = byName.get(f.name), note = noteFor(p); return h("tr", {}, h("td", {}, f.name), h("td", { class: "num" }, fmt(p.rows)), h("td", { class: note ? "warnc" : "okc" }, note || "✓"), h("td", { class: "ra" }, h("button", { class: "btn ic", "aria-label": `Remove ${f.name}`, title: "Remove this file", onclick: () => removeFile(f.name) }, "×"))); });
    const differ = merged.parts.some((p) => !p.repeated && !p.empty), ragged = merged.parts.reduce((s, p) => s + p.ragged, 0);
    filesEl.replaceChildren(...[
      h("div", { class: "mscroll", style: "max-height:260px" }, h("table", { class: "csvt mtbl" }, h("thead", {}, h("tr", {}, h("th", {}, "File"), h("th", { class: "num" }, "Rows"), h("th", {}, "Notes"), h("th"))), h("tbody", {}, rows))),
      h("div", { class: "chk ok" }, `${plural(files.length, "file")} · ${plural(merged.rows.length, "row")} · ${plural(merged.columns.length, "column")}`),
      differ ? h("div", { class: "chk warn" }, "Some parts don't have the same columns as the first. They were matched by column name and any gaps left blank.") : null,
      ragged ? h("div", { class: "chk warn" }, `${plural(ragged, "row")} had too few or too many cells and was padded or trimmed to fit.`) : null,
      merged.rows.length > EXCEL_ROWS ? h("div", { class: "chk warn" }, `That is more rows than Excel can open (${fmt(EXCEL_ROWS)}). Count and filter here, then export just the lines you need.`) : null].filter(Boolean));
  }

  // ---- count by ----
  function drawCtl() {
    const c = merged.columns, pick = () => sels.map((s) => +s.value).filter((k, i, a) => k >= 0 && a.indexOf(k) === i);
    const sels = [0, 1, 2].map((i) => h("select", { "aria-label": `Count by column ${i + 1}`, onchange: () => { cols = pick(); sel = null; sort = { by: "n", dir: -1 }; page = 0; refresh(); } },
      [h("option", { value: -1 }, "(none)"), ...c.map((n, k) => { const o = h("option", { value: k }, n || `(column ${k + 1})`); if (k === cols[i]) o.selected = true; return o; })]));
    ctlEl.replaceChildren(h("span", { class: "hint" }, "Count rows by"), sels[0], h("span", { class: "hint" }, "and"), sels[1], h("span", { class: "hint" }, "and"), sels[2]);
  }
  const arrow = (by) => (sort.by === by ? (sort.dir < 0 ? " ▼" : " ▲") : "");
  function drawCount() {
    copyCounts.hidden = dlCounts.hidden = !groups.length;
    if (!cols.length) { countEl.replaceChildren(h("div", { class: "hint" }, "Pick one to three columns, for example the endpoint and the task type, to count each combination.")); return; }
    if (!filtered.length) { countEl.replaceChildren(h("div", { class: "chk warn" }, "No rows match the filters.")); return; }
    const total = filtered.length, pct = (n) => (total ? (n / total * 100).toFixed(1) : "0.0") + "%";
    const sortBy = (by, first) => () => { sort = sort.by === by ? { by, dir: -sort.dir } : { by, dir: first }; groups = sortGroups(groups, sort); drawCount(); };
    const head = h("tr", {}, cols.map((k, i) => h("th", { class: "sortable", onclick: sortBy(i, 1), title: "Sort by this column" }, colName(k) + arrow(i))), h("th", { class: "sortable num", onclick: sortBy("n", -1), title: "Sort by count" }, "Count" + arrow("n")), h("th", { class: "num" }, "%"));
    const pickRow = (g) => { sel = g.key === sel ? null : g.key; page = 0; countEl.querySelectorAll("tr.pick").forEach((tr) => tr.classList.toggle("on", tr.dataset.key === sel)); matching = sel != null ? rowsFor(filtered, cols, selValues()) : filtered; drawRows(); };
    const body = groups.slice(0, MAX_GROUPS).map((g) => h("tr", { class: "pick" + (g.key === sel ? " on" : ""), tabindex: "0", "data-key": g.key, onclick: () => pickRow(g),
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickRow(g); } } },
      g.values.map((v) => h("td", { class: v === "" ? "blank" : "" }, showValue(v))), h("td", { class: "num" }, fmt(g.n)), h("td", { class: "num" }, pct(g.n))));
    countEl.replaceChildren(
      h("div", { class: "mscroll", style: "max-height:360px" }, h("table", { class: "csvt mtbl" }, h("thead", {}, head), h("tbody", {}, body), h("tfoot", {}, h("tr", { class: "tot" }, h("td", { colspan: cols.length }, "Total"), h("td", { class: "num" }, fmt(total)), h("td", { class: "num" }, "100%"))))),
      h("div", { class: "hint", style: "margin-top:4px" }, `${plural(groups.length, "combination")}${groups.length > MAX_GROUPS ? ` (showing the first ${fmt(MAX_GROUPS)})` : ""}. Click a row to see its lines below, and click it again to clear.`));
  }
  const countsOf = (tab) => countsTable(merged.columns, cols, groups, { tab });
  const copyCounts = h("button", { class: "btn", onclick: async () => { await navigator.clipboard.writeText(countsOf(true)); countStatus.show(`✓ Copied ${plural(groups.length, "row")}`, { ttl: 2500 }); } }, "Copy counts");
  const dlCounts = h("button", { class: "btn", onclick: () => { const t = countsOf(false); download(`${base()}-counts.csv`, buildCsv(t.head, t.body, { eol: merged.eol, bom: merged.bom })); countStatus.show("✓ Downloaded", { ttl: 2500 }); } }, "Download counts");

  // ---- filter ----
  function drawFilterNote() { filterNote.textContent = filters.length ? `${fmt(filtered.length)} of ${fmt(merged.rows.length)} rows match` : ""; }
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
  const csvOf = (rows) => buildCsv(merged.columns, rows, { eol: merged.eol, bom: merged.bom });
  const rowsName = () => (sel != null ? `${base()}-${safeName(selValues().map(showValue).join(" "))}.csv` : filters.length ? `${base()}-filtered.csv` : `${base()}-merged.csv`);
  const clearSel = h("button", { class: "btn", onclick: () => { sel = null; page = 0; countEl.querySelectorAll("tr.pick.on").forEach((tr) => tr.classList.remove("on")); compute(); drawRows(); } }, "Clear selection");
  const copyRows = h("button", { class: "btn", onclick: async () => { await navigator.clipboard.writeText(csvOf(matching)); rowsStatus.show(`✓ Copied ${plural(matching.length, "line")}`, { ttl: 2500 }); } }, "Copy");
  const dlRows = h("button", { class: "btn pri", onclick: () => { download(rowsName(), csvOf(matching)); rowsStatus.show(`✓ Downloaded ${plural(matching.length, "line")}`, { ttl: 2500 }); } }, "Download");
  function drawRows() {
    const n = matching.length, pages = Math.max(1, Math.ceil(n / PAGE)); page = Math.min(page, pages - 1);
    clearSel.hidden = sel == null; copyRows.hidden = dlRows.hidden = !n;
    rowsNote.textContent = plural(n, "line") + (sel != null ? ` · ${selValues().map(showValue).join(" · ")}` : filters.length ? " · filtered" : "");
    if (!n) { rowsEl.replaceChildren(h("div", { class: "hint" }, merged.rows.length ? "No lines to show." : "")); return; }
    const from = page * PAGE, slice = matching.slice(from, from + PAGE);
    const cell = (v) => h("td", { title: v.length > 40 ? v : null }, v);
    rowsEl.replaceChildren(
      h("div", { class: "mscroll", style: "max-height:420px" }, h("table", { class: "csvt mtbl" }, h("thead", {}, h("tr", {}, merged.columns.map((c, k) => h("th", {}, c || `(column ${k + 1})`)))), h("tbody", {}, slice.map((r) => h("tr", {}, merged.columns.map((_, k) => cell(r[k] ?? ""))))))),
      h("div", { class: "line", style: "margin:6px 0 0" },
        h("button", { class: "btn", disabled: page === 0, onclick: () => { page--; drawRows(); } }, "Previous"), h("span", { class: "hint" }, `Lines ${fmt(from + 1)} to ${fmt(from + slice.length)} of ${fmt(n)}`),
        h("button", { class: "btn", disabled: page >= pages - 1, onclick: () => { page++; drawRows(); } }, "Next")));
  }

  // ---- layout ----
  const fileInput = h("input", { type: "file", multiple: true, accept: ".csv,.txt,.tsv,text/csv,text/plain", style: "display:none", onchange: async (e) => { await addFiles([...e.target.files]); e.target.value = ""; } });
  const dropZone = h("div", { class: "dropzone" }, h("div", { class: "big" }, "Drop the files here"), h("div", { class: "hint" }, "They are added to the list and stacked"));
  const filesPanel = h("div", { class: "panel dropwrap" }, h("div", { class: "head" }, h("span", { class: "label" }, "Files")), filesEl, dropZone);
  const countPanel = h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Count by"), h("span", { class: "spacer" }), countStatus.el, copyCounts, dlCounts), ctlEl, h("div", { style: "margin-top:8px" }, countEl));
  const filterPanel = h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Filter"), filterNote, h("span", { class: "spacer" }),
    h("button", { class: "btn", onclick: () => { filters.push({ col: cols[0] ?? 0, op: "is", value: "" }); drawFilters(); filterEl.querySelector("input")?.focus(); } }, "+ Add filter")), filterEl);
  const rowsPanel = h("div", { class: "panel" }, h("div", { class: "head" }, h("span", { class: "label" }, "Matching lines"), rowsNote, h("span", { class: "spacer" }), rowsStatus.el, clearSel, copyRows, dlRows), rowsEl);
  const addBtn = h("button", { class: "btn", onclick: () => fileInput.click() }, "Add files…");
  const clearBtn = h("button", { class: "btn", onclick: clearAll }, "Clear all");
  const dlMerged = h("button", { class: "btn pri", title: "All rows from every file in one CSV", onclick: () => { download(`${base()}-merged.csv`, csvOf(merged.rows)); status.show(`✓ Downloaded ${plural(merged.rows.length, "row")}`, { ttl: 3000 }); } }, "Download merged");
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
  refresh();
  return root;
}
