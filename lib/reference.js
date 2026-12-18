// Reference tables (endpoints, custom property labels...): entries are kept in the saved-items list as {kind, name, text}, where text is the entry as JSON.
import { parseCsv } from "./csv.js";

// Built-in tables. Your own tables are made on the page itself (+ New table). unique: which field must differ between entries.
export const GROUPS = ["Saviynt", "Microsoft", "General"];
export const SECTIONS = [
  { id: "endpoints", group: "Saviynt", kind: "ref-endpoint", title: "Endpoints", tags: true, system: true, systemHead: "System name", unique: "name", name: "Endpoint name", key: "Endpoint key", keyPattern: /^[A-Za-z0-9_-]{1,40}$/, keyHint: "digits or letters, up to 40",
    hint: "Suggested in the Saviynt tools wherever an endpoint name is typed. Type a key to find its name." },
  { id: "employeetypes", group: "Saviynt", kind: "ref-employeetype", title: "Employee types", binds: ["employeetype"], unique: "name", name: "Employee type", key: "Key", keyOptional: true, noKey: true, keyPattern: /^[A-Za-z0-9_-]{1,40}$/, keyHint: "digits or letters, up to 40",
    hint: "Suggested for the employeeType column in User import CSV." },
  { id: "customprops", group: "Saviynt", kind: "ref-customprop", title: "Custom properties", tags: true, labelOf: "customproperty", unique: "key", name: "Label", key: "Number", keyPattern: /^\d{1,3}$/, keyHint: "a number such as 65",
    hint: "Names for your customproperty fields. The label is shown next to customproperty65 and similar in the attribute suggestions. Paste columns as Label, Number (a header row is best)." },
  { id: "extattrs", group: "Microsoft", kind: "ref-extattr", title: "Extension attributes", tags: true, labelOf: "extensionAttribute", unique: "key", name: "Label", key: "Number", keyPattern: /^([1-9]|1[0-5])$/, keyHint: "a number from 1 to 15",
    hint: "Names for extensionAttribute1–15. The label is shown next to extensionAttribute1 and similar in the Entra rule builders." },
];
export const TABLE_KIND = "ref-ctable", ROW_KIND = "ref-crow";
export const KINDS = [...SECTIONS.map((s) => s.kind), TABLE_KIND, ROW_KIND];

// Your own tables: a definition ({id, title, binds}) plus rows ({t: table id, name, key, note}), both kept in the saved-items list.
export function normBinds(v) {
  const parts = Array.isArray(v) ? v : String(v ?? "").split(/[,;\s]+/); const seen = new Set(), out = [];
  for (const t of parts.map((x) => String(x).trim()).filter((x) => /^[A-Za-z][A-Za-z0-9_.]{0,59}$/.test(x))) { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } }
  return out;
}
const normHeads = (h) => Object.fromEntries(["name", "key", "note"].map((k) => [k, String((h || {})[k] ?? "").trim().slice(0, 30)]));
export const newColId = () => "c" + Math.random().toString(36).slice(2, 6);
// Columns of one of your own tables: [{id, name}], up to 8, each named.
export function normCols(cols) {
  const seen = new Set(), out = [];
  for (const c of Array.isArray(cols) ? cols : []) { const name = String(c?.name ?? "").trim().slice(0, 30), id = String(c?.id ?? "").trim(), from = /^[A-Za-z0-9_:]{1,16}$/.test(String(c?.from ?? "")) ? String(c.from) : ""; if (!name || !/^[A-Za-z0-9_]{1,12}$/.test(id) || seen.has(id)) continue; seen.add(id); out.push({ id, name, ...(from ? { from } : {}) }); }
  return out.slice(0, 8);
}
export function parseTable(saved) {
  try { const x = JSON.parse(saved.text); return saved.kind === TABLE_KIND && x.id && x.title ? { id: String(x.id), title: String(x.title), binds: normBinds(x.binds), heads: normHeads(x.heads), cprops: !!x.cprops, cols: normCols(x.cols), valueCol: String(x.valueCol ?? ""), hintCol: String(x.hintCol ?? "") } : null; } catch { return null; }
}
export function tableEntry(def) { return { kind: TABLE_KIND, name: def.title, text: JSON.stringify({ id: def.id, title: def.title, binds: normBinds(def.binds), heads: normHeads(def.heads), cprops: !!def.cprops, cols: normCols(def.cols), valueCol: def.valueCol || "", hintCol: def.hintCol || "" }) }; }
export function validateTable(title, binds, tables, selfId = null, cols = null) {
  const t = String(title ?? "").trim();
  if (!t) return "Name the table."; if (t.length > 40) return "The table name can be up to 40 characters.";
  if (SECTIONS.some((x) => x.title.toLowerCase() === t.toLowerCase()) || tables.some((x) => x.id !== selfId && x.title.toLowerCase() === t.toLowerCase())) return "A table with that name already exists.";
  if (normBinds(binds).length > 12) return "Use up to 12 attribute names.";
  if (cols) { const c = normCols(cols); if (!c.length) return "Add at least one column."; if (new Set(c.map((x) => x.name.toLowerCase())).size !== c.length) return "Give each column a different name."; }
  return "ok";
}
// A table of your own. You name its columns, say which one is the suggested value and which (if any) is the hint shown beside it.
// Tables made before columns existed read as Value, Key, Note. "Custom property labels" tables stay fixed: label and property number.
export function customSection(def) {
  const hd = normHeads(def.heads), cp = !!def.cprops, binds = normBinds(def.binds), legacy = !cp && !(def.cols && def.cols.length);
  const cols = cp ? null : legacy ? [{ id: "name", name: hd.name || "Value" }, { id: "key", name: hd.key || "Key" }, { id: "note", name: hd.note || "Note" }] : normCols(def.cols);
  const valueCol = cols ? (cols.some((c) => c.id === def.valueCol) ? def.valueCol : legacy ? "name" : cols[0].id) : null;
  const hintCol = cols ? (cols.some((c) => c.id === def.hintCol) && def.hintCol !== valueCol ? def.hintCol : legacy ? "key" : "") : null;
  const cn = (id) => cols.find((c) => c.id === id)?.name;
  return { id: "c:" + def.id, group: "Saviynt", kind: ROW_KIND, tableId: def.id, custom: true, cprops: cp, tags: true, binds, title: def.title, heads: hd, cols, valueCol, hintCol, unique: cp ? "key" : "name",
    name: cols ? cn(valueCol) : hd.name || "Label", key: cols ? (hintCol ? cn(hintCol) : "Key") : hd.key || "Number", noteHead: hd.note || "Note", keyOptional: !cp,
    keyPattern: cp ? /^\d{1,3}$/ : /^.{1,60}$/, keyHint: cp ? "a number such as 65" : "up to 60 characters",
    hint: [cp ? "Shown next to customproperty65 and similar in the column suggestions." : "", binds.length ? `Suggested wherever ${binds.join(", ")} is a column or condition.` : cp ? "" : "Not suggested anywhere yet. Edit the table to choose the attributes it belongs to."].filter(Boolean).join(" ") };
}
// Each column's text for an entry (older rows kept Value/Key/Note in name/key/note), and the entry with name and key filled from the value and hint columns.
export const entryCells = (section, e) => Object.fromEntries(section.cols.map((c) => [c.id, e.cells && c.id in e.cells ? e.cells[c.id] : c.id === "name" ? e.name : c.id === "key" ? e.key : c.id === "note" ? e.note : ""]));
export function withRoles(section, e) { if (!section.cols || !e) return e; const cells = entryCells(section, e); return { ...e, cells, name: cells[section.valueCol] ?? "", key: section.hintCol ? cells[section.hintCol] ?? "" : "" }; }
export const readEntry = (section, saved) => withRoles(section, fromSaved(saved));
// Does this saved item belong to the section? (custom tables share one kind, told apart by table id)
export const mine = (section) => (x) => x.kind === section.kind && (!section.tableId || (fromSaved(x) || {}).t === section.tableId);

// Tags: a list, or text split on comma, semicolon or bar. Trimmed, de-duplicated ignoring case.
export function normTags(v) {
  const parts = Array.isArray(v) ? v : String(v ?? "").split(/[,;|]/); const seen = new Set(), out = [];
  for (const t of parts.map((x) => String(x).trim()).filter(Boolean)) { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } }
  return out;
}
export function toEntry(kind, e, tableId = null) { const x = { name: String(e.name ?? "").trim(), key: String(e.key ?? "").trim(), note: String(e.note ?? "").trim() }; const sy = String(e.system ?? "").trim(); if (sy) x.system = sy; const tg = normTags(e.tags); if (tg.length) x.tags = tg; if (tableId) x.t = tableId; if (e.cells && typeof e.cells === "object") x.cells = Object.fromEntries(Object.entries(e.cells).map(([k, v]) => [k, String(v ?? "").trim()])); return { kind, name: x.name, text: JSON.stringify(x) }; }
export function fromSaved(s) { try { const x = JSON.parse(s.text); return { name: String(x.name ?? s.name ?? ""), key: String(x.key ?? ""), system: String(x.system ?? ""), tags: normTags(x.tags), t: x.t ? String(x.t) : "", cells: x.cells && typeof x.cells === "object" ? Object.fromEntries(Object.entries(x.cells).map(([k, v]) => [k, String(v ?? "")])) : null, note: String(x.note ?? "") }; } catch { return null; } }

// "ok" or a message saying what to fix.
export function validate(section, e, others = [], self = null) {
  const name = String(e.name ?? "").trim(), key = String(e.key ?? "").trim(), note = String(e.note ?? "").trim();
  if (!name) return `Enter the ${section.name.toLowerCase()}.`;
  if (name.length > 100) return `The ${section.name.toLowerCase()} can be up to 100 characters.`;
  if (!key && !section.keyOptional) return `Enter the ${section.key.toLowerCase()}.`;
  if (key && !section.keyPattern.test(key)) return `The ${section.key.toLowerCase()} should be ${section.keyHint}.`;
  if (String(e.system ?? "").trim().length > 100) return "The system name can be up to 100 characters.";
  const tg = normTags(e.tags); if (tg.length > 10) return "Use up to 10 tags."; if (tg.some((t) => t.length > 30)) return "Each tag can be up to 30 characters.";
  if (note.length > 200) return "The note can be up to 200 characters.";
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  if (others.some((o) => o !== self && same(o[section.unique], e[section.unique]))) return `Another entry already has that ${section[section.unique].toLowerCase()}.`;
  return "ok";
}

// Pasted or file text with name and key columns (comma or tab separated, header row optional) -> entries.
export function parseImport(text, section = null) {
  const t = String(text ?? "").replace(/^﻿/, ""); if (!t.trim()) return [];
  const rows = parseCsv(t, t.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : undefined).map((r) => r.map((c) => String(c ?? "").trim())).filter((r) => r.some(Boolean));
  if (!rows.length) return [];
  const head = rows[0].map((c) => c.toLowerCase().replace(/[^a-z]/g, ""));
  const find = (re) => head.findIndex((c) => re.test(c));
  const nn = (x) => String(x ?? "").toLowerCase().replace(/[^a-z]/g, ""), own = (x) => { const w = nn(x); return w ? head.findIndex((c) => c === w) : -1; };
  let ni = own(section?.name), ki = own(section?.key);
  if (ni < 0) ni = find(/name|label/); if (ki < 0) ki = find(/key|id$|number|num$/);
  let oi = find(/note|desc|comment/), si = section?.system ? find(/system/) : -1, ti = section?.tags ? find(/tag/) : -1;
  if (si === ni) si = -1;
  if (section?.noKey) ki = -1;
  const hasHeader = ni >= 0 && ni !== ki && (ki >= 0 || !!section?.keyOptional);
  if (!hasHeader) { const k = section?.noKey ? 0 : 1; ni = 0; ki = section?.noKey ? -1 : 1; si = section?.system ? 2 : -1; oi = (section?.system ? 3 : 2) - (section?.noKey ? 1 : 0); ti = section?.tags ? oi + 1 : -1; }
  return rows.slice(hasHeader ? 1 : 0).map((r) => ({ name: r[ni] ?? "", key: ki >= 0 ? r[ki] ?? "" : "", system: si >= 0 ? r[si] ?? "" : "", tags: ti >= 0 ? normTags(r[ti]) : [], note: oi >= 0 ? r[oi] ?? "" : "" })).filter((e) => e.name || e.key);
}

// Import for tables with their own columns: a header row naming the columns (any order), or the columns in order; tags last.
export function parseImportCols(text, section) {
  const t = String(text ?? "").replace(/^﻿/, ""); if (!t.trim()) return [];
  const rows = parseCsv(t, t.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : undefined).map((r) => r.map((c) => String(c ?? "").trim())).filter((r) => r.some(Boolean));
  if (!rows.length) return [];
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, ""), names = section.cols.map((c) => norm(c.name)), head = rows[0].map(norm);
  const hasHeader = head.some((h) => h && names.includes(h)), idx = section.cols.map((_, i) => (hasHeader ? head.indexOf(names[i]) : i));
  const ti = hasHeader ? head.findIndex((h) => h === "tags" || h === "tag") : section.cols.length;
  return rows.slice(hasHeader ? 1 : 0).map((r) => { const cells = Object.fromEntries(section.cols.map((c, i) => [c.id, idx[i] >= 0 ? r[idx[i]] ?? "" : ""]));
    return { cells, name: cells[section.valueCol] ?? "", key: section.hintCol ? cells[section.hintCol] ?? "" : "", system: "", tags: ti >= 0 ? normTags(r[ti]) : [], note: "" }; }).filter((e) => e.name || e.key);
}

// Merge entries into the saved list: same unique field = update in place, otherwise append. Invalid ones are counted and skipped.
export function mergeEntries(saved, section, entries) {
  const list = [...saved]; let added = 0, updated = 0, skipped = 0; const problems = [];
  for (const e of entries) {
    const cur = list.filter(mine(section)).map((x) => readEntry(section, x)).filter(Boolean);
    if (validate(section, e, cur.filter((c) => c[section.unique].toLowerCase() !== String(e[section.unique]).trim().toLowerCase())) !== "ok") { skipped++; problems.push({ row: e.name || e.key || "(blank)", why: validate(section, e, cur.filter((c) => c[section.unique].toLowerCase() !== String(e[section.unique]).trim().toLowerCase())) }); continue; }
    const idx = list.findIndex((s) => mine(section)(s) && (readEntry(section, s) || {})[section.unique]?.toLowerCase() === String(e[section.unique]).trim().toLowerCase());
    if (idx >= 0) { const old = readEntry(section, list[idx]) || {}; list[idx] = toEntry(section.kind, { ...e, cells: e.cells || old.cells, system: e.system || old.system, tags: normTags(e.tags).length ? e.tags : old.tags }, section.tableId); updated++; } else { list.push(toEntry(section.kind, e, section.tableId)); added++; }
  }
  return { list, added, updated, skipped, problems };
}

// Suggestions: names, plus names whose key equals a typed number. rank puts exact key matches first.
export function endpointRank(typed, entries) {
  const q = String(typed ?? "").trim().toLowerCase().replace(/[\s_-]+/g, ""); if (!q) return entries.map((e) => e.name);
  const norm = (s) => String(s).toLowerCase().replace(/[\s_-]+/g, "");
  const byKey = entries.filter((e) => String(e.key).toLowerCase() === q).map((e) => e.name);
  const byName = entries.filter((e) => !byKey.includes(e.name) && norm(e.name).includes(q)).sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1)).map((e) => e.name);
  return [...byKey, ...byName];
}

// Entries that share a key with another entry: [{key, names: [...]}]. Only where keys exist and are not enforced as unique already.
export function duplicateKeys(section, rows) {
  if (!section || section.noKey || section.unique === "key") return [];
  const by = new Map();
  for (const e of rows) { const k = String(e.key ?? "").trim().toLowerCase(); if (!k) continue; (by.get(k) || by.set(k, { key: String(e.key).trim(), names: [] }).get(k)).names.push(e.name); }
  return [...by.values()].filter((g) => g.names.length > 1);
}
// The other entries that already use this entry's key (for a warning when adding or editing).
export function sharesKey(section, e, rows, self = null) {
  const k = String(e.key ?? "").trim().toLowerCase(); if (!k || section.noKey || section.unique === "key") return [];
  return rows.filter((r) => r !== self && String(r.key ?? "").trim().toLowerCase() === k).map((r) => r.name);
}

// The columns a table has, as {label, get(entry)} in the order shown, ending with Tags. Used by the page and by CSV export.
export function tableFields(section) {
  if (section.cols) return [...section.cols.map((c) => ({ label: c.name, get: (e) => (e.cells || {})[c.id] ?? "" })), ...(section.tags ? [{ label: "Tags", get: (e) => normTags(e.tags).join(", ") }] : [])];
  return [{ label: section.name, get: (e) => e.name }, ...(section.noKey ? [] : [{ label: section.key, get: (e) => e.key }]), ...(section.system ? [{ label: section.systemHead, get: (e) => e.system }] : []), { label: section.noteHead || "Note", get: (e) => e.note }, ...(section.tags ? [{ label: "Tags", get: (e) => normTags(e.tags).join(", ") }] : [])];
}
// A table as CSV text (header row first). Importing the same text back gives the same entries.
export function exportTableCsv(section, rows) {
  const f = tableFields(section), q = (v) => { const t = String(v ?? ""); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [f.map((x) => q(x.label)), ...rows.map((e) => f.map((x) => q(x.get(e))))].map((r) => r.join(",")).join("\r\n") + "\r\n";
}
// A column that takes its values from another table: which of this table's values are not in that table (case ignored).
export const missingFrom = (values, sourceNames) => { const have = new Set(sourceNames.map((n) => String(n).trim().toLowerCase())); return values.filter((v) => String(v ?? "").trim() && !have.has(String(v).trim().toLowerCase())); };
