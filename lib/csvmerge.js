// Merge CSV files that Saviynt exported in parts (it splits at 50,000 lines), count rows by one or more columns, filter, and write rows back out.
// Pure functions. Values are never reformatted, so IDs and dates stay exactly as exported.
import { parseCsv } from "./csv.js";

export const EXCEL_ROWS = 1048575; // Excel's limit is 1,048,576 lines including the header

// Part 2 before part 10.
export const naturalCompare = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });

// Bytes to text, honouring a UTF-16 byte order mark. Reports whether the file had a BOM and which line ending it used.
export function decodeBytes(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const enc = u[0] === 0xff && u[1] === 0xfe ? "utf-16le" : u[0] === 0xfe && u[1] === 0xff ? "utf-16be" : "utf-8";
  const text = new TextDecoder(enc).decode(u);
  return { text, bom: enc !== "utf-8" || (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf), eol: /\r\n/.test(text.slice(0, 20000)) ? "\r\n" : "\n" };
}

// Quote-free text (most Saviynt exports) is split directly; anything with quotes goes through the full parser.
export function parseText(text) {
  const s = String(text ?? "").replace(/^\uFEFF/, "");
  if (s.includes('"')) return parseCsv(s);
  const first = s.split(/\r?\n/, 1)[0], d = first.includes("\t") && !first.includes(",") ? "\t" : ",";
  const out = []; for (const line of s.split(/\r?\n/)) if (line !== "") out.push(line.split(d));
  return out;
}

const norm = (v) => String(v ?? "").trim().toLowerCase();

// Stack parts into one table. Each part's first row is its header. Columns are matched by name (ignoring case and spaces at the ends),
// so a part with the same columns in another order still lines up; a column only some parts have is added, and the others get a blank.
// parts: [{ name, text, bom?, eol? }] in the order wanted. Returns { columns, rows, parts: [{ name, rows, repeated, added, missing, ragged }], bom, eol }.
export function mergeParts(parts) {
  let columns = null, key = null, rows = [], bom = false, eol = "\r\n";
  const info = [];
  parts.forEach((p, n) => {
    const grid = parseText(p.text);
    if (n === 0) { bom = !!p.bom; eol = p.eol || "\r\n"; }
    if (!grid.length) { info.push({ name: p.name, rows: 0, repeated: false, added: [], missing: [], ragged: 0, empty: true }); return; }
    const head = grid[0].map((c) => c.trim());
    const item = { name: p.name, rows: grid.length - 1, repeated: true, added: [], missing: [], ragged: 0 };
    if (!columns) { columns = head; key = head.map(norm); }
    // the header of every part after the first normally repeats the first one
    const same = head.length === columns.length && head.every((c, k) => norm(c) === key[k]);
    if (same) {
      const w = columns.length;
      for (let i = 1; i < grid.length; i++) {
        const r = grid[i];
        if (r.length === w) rows.push(r); else { item.ragged++; const q = r.slice(0, w); while (q.length < w) q.push(""); rows.push(q); }
      }
    } else {
      item.repeated = false;
      const map = head.map((c) => { let k = key.indexOf(norm(c)); if (k < 0) { columns.push(c); key.push(norm(c)); k = columns.length - 1; item.added.push(c); } return k; });
      item.missing = columns.filter((_, k) => !map.includes(k));
      // rows already stacked get blanks for columns that arrived later
      if (item.added.length) for (const r of rows) while (r.length < columns.length) r.push("");
      for (let i = 1; i < grid.length; i++) {
        const r = grid[i], q = new Array(columns.length).fill("");
        if (r.length !== head.length) item.ragged++;
        for (let k = 0; k < head.length; k++) q[map[k]] = r[k] ?? "";
        rows.push(q);
      }
    }
    info.push(item);
  });
  return { columns: columns || [], rows, parts: info, bom, eol };
}

// "Export_Analytics_part3.csv" -> "Export_Analytics"; used to name the output files.
export function baseName(names) {
  const first = [...names].sort(naturalCompare)[0] || "";
  const b = first.replace(/\.[^.]+$/, "").replace(/[\s_.-]*(\(\s*\d{1,3}\s*\)|(?:part|pt|page)?[\s_.-]*\d{1,3})$/i, "").trim();
  return (b || "merged").replace(/[\\/:*?"<>|]+/g, "-");
}
export const safeName = (s, max = 60) => String(s).replace(/[^A-Za-z0-9._ -]+/g, "-").replace(/\s+/g, " ").replace(/^[-. ]+|[-. ]+$/g, "").slice(0, max) || "rows";

const BLANK = "(blank)";
// Counts of each combination of the chosen columns. Returns groups sorted by count (largest first), then by value.
// cols: column indexes. Each group is { values: [...], n, key } where key identifies the combination.
export function countBy(rows, cols) {
  const m = new Map();
  for (const r of rows) {
    const vals = cols.map((k) => String(r[k] ?? "").trim());
    const key = vals.join("\u0001"), g = m.get(key);
    if (g) g.n++; else m.set(key, { values: vals, n: 1, key });
  }
  return sortGroups([...m.values()], { by: "n", dir: -1 });
}
// by: "n", or the position (0, 1, …) of a grouped column for an alphabetical sort (that column first, then the others). dir: -1 largest / Z first, 1 smallest / A first.
export function sortGroups(groups, { by = "n", dir = -1 } = {}) {
  const alpha = (a, b, from = 0) => { for (let i = from; i < a.values.length; i++) { const c = naturalCompare(a.values[i], b.values[i]); if (c) return c; } return 0; };
  const cmp = by === "n"
    ? (a, b) => dir * (a.n - b.n) || alpha(a, b)
    : (a, b) => dir * (naturalCompare(a.values[by], b.values[by]) || alpha(a, b));
  return [...groups].sort(cmp);
}
export const showValue = (v) => (v === "" ? BLANK : v);
export const keyOf = (values) => values.join("\u0001");

// Rows that satisfy every filter. filter: { col, op: is | isnot | contains | notcontains | blank | notblank, value }. Text comparisons ignore case.
export const OPS = [["is", "is"], ["isnot", "is not"], ["contains", "contains"], ["notcontains", "doesn't contain"], ["blank", "is blank"], ["notblank", "is not blank"]];
export function applyFilters(rows, filters) {
  const fs = filters.filter((f) => f && f.col >= 0 && (f.op === "blank" || f.op === "notblank" || String(f.value ?? "") !== ""));
  if (!fs.length) return rows;
  const t = fs.map((f) => ({ col: f.col, op: f.op, v: norm(f.value) }));
  return rows.filter((r) => t.every((f) => {
    const x = norm(r[f.col]);
    switch (f.op) {
      case "is": return x === f.v; case "isnot": return x !== f.v;
      case "contains": return x.includes(f.v); case "notcontains": return !x.includes(f.v);
      case "blank": return x === ""; case "notblank": return x !== "";
      default: return true;
    }
  }));
}
// Rows belonging to one combination from countBy.
export function rowsFor(rows, cols, values) { return rows.filter((r) => cols.every((k, i) => String(r[k] ?? "").trim() === values[i])); }

const needsQuote = (v) => /[",\r\n]/.test(v) || /^\s|\s$/.test(v);
const esc = (v) => { v = String(v ?? ""); return needsQuote(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export function buildCsv(columns, rows, { eol = "\r\n", bom = false } = {}) {
  const out = new Array(rows.length + 1); out[0] = columns.map(esc).join(",");
  for (let i = 0; i < rows.length; i++) out[i + 1] = rows[i].map(esc).join(",");
  return (bom ? "\uFEFF" : "") + out.join(eol) + eol;
}
// The counts table as CSV (with a Count column), or tab-separated for pasting into a sheet or ticket.
// totals: add a column with the total for the first grouped column's value (for example all of an endpoint's tasks), repeated on each of its rows.
export function countsTable(columns, cols, groups, { tab = false, totals = false } = {}) {
  const sum = new Map(); if (totals) for (const g of groups) sum.set(g.values[0], (sum.get(g.values[0]) || 0) + g.n);
  const head = [...cols.map((k) => columns[k]), "Count", ...(totals ? [`${columns[cols[0]]} total`] : [])];
  const body = groups.map((g) => [...g.values, String(g.n), ...(totals ? [String(sum.get(g.values[0]))] : [])]);
  if (!tab) return { head, body };
  return [head, ...body].map((r) => r.map((v) => String(v).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
}

// First guesses for the columns to count by: the endpoint column and the task type column, when the file has them.
export function guessColumns(columns) {
  const low = columns.map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const at = (...tests) => { for (const t of tests) { const k = low.findIndex(t); if (k >= 0) return k; } return -1; };
  const ep = at((c) => c === "endpoint" || c === "endpointname", (c) => c.includes("endpoint"));
  const tt = at((c) => c === "tasktype" || c === "tasktypename", (c) => c.includes("task") && c.includes("type"), (c) => c === "type");
  return [ep, tt].filter((k) => k >= 0);
}

// ---- grouped (pivot-style) view: the first column as a heading with its total, the next column's values under it, and so on ----
export const nodeKey = (values) => values.length + ":" + values.join("\u0001");
// Build the tree from countBy's groups. Each node is { values: [the path down to it], label, n (its total), level, children }.
export function groupTree(groups) {
  const top = [];
  const find = (list, values, label, level) => { let n = list.find((x) => x.label === label); if (!n) { n = { values, label, n: 0, level, children: [] }; list.push(n); } return n; };
  for (const g of groups) {
    let list = top;
    g.values.forEach((v, i) => { const node = find(list, g.values.slice(0, i + 1), v, i); node.n += g.n; list = node.children; });
  }
  return top;
}
// Sort every level the same way: by count (by "n") or alphabetically (any other value of by).
export function sortTree(nodes, { by = "n", dir = -1 } = {}) {
  const cmp = by === "n" ? (a, b) => dir * (a.n - b.n) || naturalCompare(a.label, b.label) : (a, b) => dir * naturalCompare(a.label, b.label);
  return [...nodes].sort(cmp).map((x) => (x.children.length ? { ...x, children: sortTree(x.children, { by, dir }) } : x));
}
// The rows to show, top to bottom, leaving out what sits under a collapsed node (collapsed: a Set of nodeKey values).
export function flattenTree(nodes, collapsed = new Set(), out = []) {
  for (const x of nodes) { out.push(x); if (x.children.length && !collapsed.has(nodeKey(x.values))) flattenTree(x.children, collapsed, out); }
  return out;
}
export const parentKeys = (nodes, out = []) => { for (const x of nodes) if (x.children.length) { out.push(nodeKey(x.values)); parentKeys(x.children, out); } return out; };

// ---- duplicates and single-column lists ----
const dupKey = (v) => String(v ?? "").trim().toLowerCase();
// Keep the first (or last, keep: "last") row for each value of one column (col >= 0), or for each whole row (col < 0); the order of the rows kept is unchanged. Compared after trimming and ignoring case; a blank value in the chosen column is never a duplicate of another blank.
export function dedupeRows(rows, col = -1, { keep = "first" } = {}) {
  const seen = new Set(), flag = new Array(rows.length).fill(true);
  const key = (r) => (col >= 0 ? dupKey(r[col]) : r.map(dupKey).join("\u0001"));
  const order = keep === "last" ? [...rows.keys()].reverse() : [...rows.keys()];
  for (const i of order) {
    const k = key(rows[i]); if (col >= 0 && k === "") continue;
    if (seen.has(k)) flag[i] = false; else seen.add(k);
  }
  const out = rows.filter((_, i) => flag[i]);
  return { rows: out, removed: rows.length - out.length };
}
// The values of one column, in row order, skipping blanks. unique: each value once (first spelling kept, compared after trimming and ignoring case).
export function columnValues(rows, col, { unique = false } = {}) {
  const out = [], seen = new Set();
  for (const r of rows) {
    const v = String(r[col] ?? "").trim(); if (v === "") continue;
    if (unique) { const k = v.toLowerCase(); if (seen.has(k)) continue; seen.add(k); }
    out.push(v);
  }
  return out;
}

// ---- saved combinations: the way you set the counting up, stored by column name so they survive a different column order ----
export const MAX_COMBOS = 20;
export const cleanComboName = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 40);
const str = (v, n = 200) => (typeof v === "string" ? v.slice(0, n) : "");
export function cleanCombo(c) {
  if (!c || typeof c !== "object") return null;
  const name = cleanComboName(c.name), cols = (Array.isArray(c.cols) ? c.cols : []).map((x) => str(x)).filter(Boolean).slice(0, 3);
  if (!name || !cols.length) return null;
  const by = c.sort && (c.sort.by === "n" || [0, 1, 2].includes(c.sort.by)) ? c.sort.by : "n", dir = c.sort && c.sort.dir === 1 ? 1 : -1;
  const out = { name, cols, sort: { by, dir }, view: c.view === "flat" ? "flat" : "grouped", totals: c.totals === true };
  if (Array.isArray(c.filters)) out.filters = c.filters.filter((f) => f && typeof f === "object" && str(f.col) && OPS.some((o) => o[0] === f.op)).slice(0, 10).map((f) => ({ col: str(f.col), op: f.op, value: str(f.value, 500) }));
  if (c.dedupe && typeof c.dedupe === "object") out.dedupe = { on: c.dedupe.on !== false, col: str(c.dedupe.col) || null, keep: c.dedupe.keep === "last" ? "last" : "first" };
  if (c.copy && typeof c.copy === "object" && str(c.copy.col)) out.copy = { col: str(c.copy.col), unique: c.copy.unique === true, sql: c.copy.sql === true };
  return out;
}
export function cleanCombos(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const x of list) { const c = cleanCombo(x); if (!c || seen.has(c.name.toLowerCase())) continue; seen.add(c.name.toLowerCase()); out.push(c); if (out.length >= MAX_COMBOS) break; }
  return out;
}
export function mergeCombos(existing, incoming) {
  const out = cleanCombos(existing); let added = 0;
  for (const c of cleanCombos(incoming)) { if (out.length >= MAX_COMBOS) break; if (!out.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) { out.push(c); added++; } }
  return { list: out, added };
}
// st: { cols (column indexes), sort, view, totals, filters [{col, op, value}], dedupe {on, col, keep}, copyCol, copyUnique, copySql }. include: { filters, dedupe, copy } booleans.
export function makeCombo(name, st, columns, include = {}) {
  const nm = (k) => columns[k] ?? "";
  const c = { name, cols: st.cols.map(nm), sort: { by: st.sort.by, dir: st.sort.dir }, view: st.view, totals: !!st.totals };
  if (include.filters) c.filters = st.filters.map((f) => ({ col: nm(f.col), op: f.op, value: f.value }));
  if (include.dedupe) c.dedupe = { on: !!st.dedupe.on, col: st.dedupe.col >= 0 ? nm(st.dedupe.col) : null, keep: st.dedupe.keep };
  if (include.copy) c.copy = { col: nm(st.copyCol), unique: !!st.copyUnique, sql: !!st.copySql };
  return cleanCombo(c);
}
// Match a saved combination to the columns of the files now loaded. missing lists the saved column names that aren't there.
export function resolveCombo(c, columns) {
  const idx = new Map(); columns.forEach((n, k) => { const key = String(n).trim().toLowerCase(); if (!idx.has(key)) idx.set(key, k); });
  const find = (n) => (n == null ? -1 : idx.has(String(n).trim().toLowerCase()) ? idx.get(String(n).trim().toLowerCase()) : -1);
  const missing = [], note = (n) => { if (!missing.includes(n)) missing.push(n); };
  const cols = []; c.cols.forEach((n) => { const k = find(n); if (k < 0) note(n); else if (!cols.includes(k)) cols.push(k); });
  const r = { cols, sort: { by: c.sort.by === "n" || c.sort.by < cols.length ? c.sort.by : "n", dir: c.sort.dir }, view: c.view, totals: c.totals, missing };
  if (c.filters) r.filters = c.filters.map((f) => ({ col: find(f.col), op: f.op, value: f.value })).filter((f, i) => { if (f.col < 0) note(c.filters[i].col); return f.col >= 0; });
  if (c.dedupe) { const k = c.dedupe.col == null ? -1 : find(c.dedupe.col); if (c.dedupe.col != null && k < 0) { note(c.dedupe.col); r.dedupe = { on: false, col: -1, keep: c.dedupe.keep }; } else r.dedupe = { on: c.dedupe.on !== false, col: k, keep: c.dedupe.keep }; }
  if (c.copy) { const k = find(c.copy.col); if (k < 0) note(c.copy.col); else r.copy = { col: k, unique: c.copy.unique, sql: c.copy.sql }; }
  return r;
}
