// Reference tables (endpoints, custom property labels...): entries are kept in the saved-items list as {kind, name, text}, where text is the entry as JSON.
import { parseCsv } from "./csv.js";

// Add a section here to give the Reference page another table. unique: which field must differ between entries.
export const GROUPS = ["Saviynt", "Microsoft", "General"];
export const SECTIONS = [
  { id: "endpoints", group: "Saviynt", kind: "ref-endpoint", title: "Endpoints", tags: true, system: true, systemHead: "System name", unique: "name", name: "Endpoint name", key: "Endpoint key", keyPattern: /^[A-Za-z0-9_-]{1,40}$/, keyHint: "digits or letters, up to 40",
    hint: "Suggested in the Saviynt tools wherever an endpoint name is typed. Type a key to find its name." },
  { id: "customprops", group: "Saviynt", kind: "ref-customprop", title: "Custom properties", unique: "key", name: "Label", key: "Number", keyPattern: /^\d{1,3}$/, keyHint: "a number such as 65",
    hint: "A label for each custom property, shown next to customproperty65 in the column suggestions." },
  { id: "employeetypes", group: "Saviynt", kind: "ref-employeetype", title: "Employee types", binds: ["employeetype"], unique: "name", name: "Employee type", key: "Key", keyOptional: true, keyPattern: /^[A-Za-z0-9_-]{1,40}$/, keyHint: "digits or letters, up to 40",
    hint: "Suggested for the employeeType column in User import CSV. The key is optional." },
];
export const TABLE_KIND = "ref-ctable", ROW_KIND = "ref-crow";
export const KINDS = [...SECTIONS.map((s) => s.kind), TABLE_KIND, ROW_KIND];

// Your own tables: a definition ({id, title, binds}) plus rows ({t: table id, name, key, note}), both kept in the saved-items list.
export function normBinds(v) {
  const parts = Array.isArray(v) ? v : String(v ?? "").split(/[,;\s]+/); const seen = new Set(), out = [];
  for (const t of parts.map((x) => String(x).trim()).filter((x) => /^[A-Za-z][A-Za-z0-9_.]{0,59}$/.test(x))) { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } }
  return out;
}
export function parseTable(saved) { try { const x = JSON.parse(saved.text); return saved.kind === TABLE_KIND && x.id && x.title ? { id: String(x.id), title: String(x.title), binds: normBinds(x.binds) } : null; } catch { return null; } }
export function tableEntry(def) { return { kind: TABLE_KIND, name: def.title, text: JSON.stringify({ id: def.id, title: def.title, binds: normBinds(def.binds) }) }; }
export function validateTable(title, binds, tables, selfId = null) {
  const t = String(title ?? "").trim();
  if (!t) return "Name the table."; if (t.length > 40) return "The table name can be up to 40 characters.";
  if (SECTIONS.some((x) => x.title.toLowerCase() === t.toLowerCase()) || tables.some((x) => x.id !== selfId && x.title.toLowerCase() === t.toLowerCase())) return "A table with that name already exists.";
  if (normBinds(binds).length > 12) return "Use up to 12 attribute names.";
  return "ok";
}
export function customSection(def) {
  return { id: "c:" + def.id, group: "Saviynt", kind: ROW_KIND, tableId: def.id, custom: true, binds: normBinds(def.binds), title: def.title, unique: "name", name: "Value", key: "Key", keyOptional: true,
    keyPattern: /^[A-Za-z0-9_.-]{1,40}$/, keyHint: "letters, digits, _ . - up to 40",
    hint: def.binds && def.binds.length ? `Suggested wherever ${normBinds(def.binds).join(", ")} is a column or condition.` : "Not suggested anywhere yet. Edit the table to choose the attributes it belongs to." };
}
// Does this saved item belong to the section? (custom tables share one kind, told apart by table id)
export const mine = (section) => (x) => x.kind === section.kind && (!section.tableId || (fromSaved(x) || {}).t === section.tableId);

// Tags: a list, or text split on comma, semicolon or bar. Trimmed, de-duplicated ignoring case.
export function normTags(v) {
  const parts = Array.isArray(v) ? v : String(v ?? "").split(/[,;|]/); const seen = new Set(), out = [];
  for (const t of parts.map((x) => String(x).trim()).filter(Boolean)) { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t); } }
  return out;
}
export function toEntry(kind, e, tableId = null) { const x = { name: String(e.name ?? "").trim(), key: String(e.key ?? "").trim(), note: String(e.note ?? "").trim() }; const sy = String(e.system ?? "").trim(); if (sy) x.system = sy; const tg = normTags(e.tags); if (tg.length) x.tags = tg; if (tableId) x.t = tableId; return { kind, name: x.name, text: JSON.stringify(x) }; }
export function fromSaved(s) { try { const x = JSON.parse(s.text); return { name: String(x.name ?? s.name ?? ""), key: String(x.key ?? ""), system: String(x.system ?? ""), tags: normTags(x.tags), t: x.t ? String(x.t) : "", note: String(x.note ?? "") }; } catch { return null; } }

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
  let ni = find(/name|label/), ki = find(/key|id$|number|num$/), oi = find(/note|desc|comment/), si = section?.system ? find(/system/) : -1, ti = section?.tags ? find(/tag/) : -1;
  if (si === ni) si = -1;
  const hasHeader = ni >= 0 && ki >= 0 && ni !== ki;
  if (!hasHeader) { ni = 0; ki = 1; si = section?.system ? 2 : -1; oi = section?.system ? 3 : 2; ti = section?.tags ? 4 : -1; }
  return rows.slice(hasHeader ? 1 : 0).map((r) => ({ name: r[ni] ?? "", key: r[ki] ?? "", system: si >= 0 ? r[si] ?? "" : "", tags: ti >= 0 ? normTags(r[ti]) : [], note: oi >= 0 ? r[oi] ?? "" : "" })).filter((e) => e.name || e.key);
}

// Merge entries into the saved list: same unique field = update in place, otherwise append. Invalid ones are counted and skipped.
export function mergeEntries(saved, section, entries) {
  const list = [...saved]; let added = 0, updated = 0, skipped = 0;
  for (const e of entries) {
    const cur = list.filter(mine(section)).map(fromSaved).filter(Boolean);
    if (validate(section, e, cur.filter((c) => c[section.unique].toLowerCase() !== String(e[section.unique]).trim().toLowerCase())) !== "ok") { skipped++; continue; }
    const idx = list.findIndex((s) => mine(section)(s) && (fromSaved(s) || {})[section.unique]?.toLowerCase() === String(e[section.unique]).trim().toLowerCase());
    if (idx >= 0) { const old = fromSaved(list[idx]) || {}; list[idx] = toEntry(section.kind, { ...e, system: e.system || old.system, tags: normTags(e.tags).length ? e.tags : old.tags }, section.tableId); updated++; } else { list.push(toEntry(section.kind, e, section.tableId)); added++; }
  }
  return { list, added, updated, skipped };
}

// Suggestions: names, plus names whose key equals a typed number. rank puts exact key matches first.
export function endpointRank(typed, entries) {
  const q = String(typed ?? "").trim().toLowerCase().replace(/[\s_-]+/g, ""); if (!q) return entries.map((e) => e.name);
  const norm = (s) => String(s).toLowerCase().replace(/[\s_-]+/g, "");
  const byKey = entries.filter((e) => String(e.key).toLowerCase() === q).map((e) => e.name);
  const byName = entries.filter((e) => !byKey.includes(e.name) && norm(e.name).includes(q)).sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1)).map((e) => e.name);
  return [...byKey, ...byName];
}
