// CSV parse / build / check for Saviynt user imports. Pure functions.
import { rankOptions } from "./suggest.js";
import { SAVIYNT_ATTRIBUTES, SAVIYNT_DATE_ATTRS, ENCRYPTED_PROPS, HASHED_PROPS } from "./saviyntRule.js";

// RFC 4180: quoted fields, "" escapes, commas and line breaks inside quotes. Also accepts tab-separated (Excel paste).
export function parseCsv(text, delimiter) {
  let s = String(text ?? "").replace(/^﻿/, "");
  if (!delimiter) { const first = s.split(/\r?\n/, 1)[0]; delimiter = first.includes("\t") && !first.includes(",") ? "\t" : ","; }
  const rows = []; let row = [], cur = "", q = false, i = 0;
  while (i < s.length) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i += 2; continue; } q = false; i++; continue; }
      cur += c; i++; continue;
    }
    if (c === '"' && cur === "") { q = true; i++; continue; }
    if (c === delimiter) { row.push(cur); cur = ""; i++; continue; }
    if (c === "\r" || c === "\n") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; i++; continue; }
    cur += c; i++;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

const needsQuote = (v) => /[",\r\n]/.test(v) || /^\s|\s$/.test(v);
export function toCsv(columns, rows, { eol = "\r\n", bom = false } = {}) {
  const esc = (v) => { v = String(v ?? ""); return needsQuote(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  rows = exportRows(columns, rows);
  const lines = [columns.map(esc).join(","), ...rows.map((r) => columns.map((_, k) => esc(r[k])).join(","))];
  return (bom ? "﻿" : "") + lines.join(eol) + eol;
}

// Turn a parsed grid (first row = headers) into { columns, rows }. Date columns are recognised by their tidied name (ENDDATE counts as enddate),
// and slash dates are read as mm/dd/yyyy (Saviynt's format) unless order is "dmy".
export function gridToTable(grid, order = "mdy") {
  if (!grid.length) return { columns: [], rows: [] };
  const columns = grid[0].map((c) => c.trim()), dateCols = tidyHeaders(columns).columns;
  return { columns, rows: importRows(dateCols, grid.slice(1).map((r) => columns.map((_, k) => r[k] ?? "")), order) };
}

// How the slash dates in a raw grid will be read: how many, how many could be either order (both parts 12 or less and different), and one example.
export function dateReport(grid, order = "mdy") {
  if (!grid.length) return { count: 0, ambiguous: 0, example: null };
  const cols = tidyHeaders(grid[0].map((c) => c.trim())).columns; let count = 0, ambiguous = 0, example = null;
  grid.slice(1).forEach((r) => cols.forEach((c, k) => { if (!isDateCol(c)) return; const m = US_RE.exec(String(r[k] ?? "").trim()); if (!m) return;
    count++; const a = +m[1], b = +m[2]; if (a <= 12 && b <= 12 && a !== b) { ambiguous++; if (!example || !example.amb) example = { raw: m[0], iso: usToIso(m[0], order), amb: true }; } else if (!example) example = { raw: m[0], iso: usToIso(m[0], order), amb: false }; }));
  return { count, ambiguous, example };
}

// Add an imported table's rows to an existing one: columns are matched by name (ignoring case), columns the table lacks are added.
export function mergeTables(columns, rows, t) {
  const cols = [...columns], map = t.columns.map((c) => { const k = cols.findIndex((x) => x.trim().toLowerCase() === c.trim().toLowerCase()); if (k >= 0) return k; cols.push(c); return cols.length - 1; });
  const isBlank = (r) => r.every((v) => String(v ?? "").trim() === "");
  const base = rows.filter((r) => !isBlank(r)).map((r) => cols.map((_, k) => r[k] ?? ""));
  const added = t.rows.map((r) => { const n = cols.map(() => ""); map.forEach((k, i) => { n[k] = r[i] ?? ""; }); return n; });
  return { columns: cols, rows: [...base, ...added], addedColumns: cols.slice(columns.length) };
}

const normKey = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const SYNONYMS = { emailaddress: "email", mail: "email", givenname: "firstname", surname: "lastname", familyname: "lastname", department: "departmentname", mobile: "phonenumber", phone: "phonenumber", expirydate: "enddate", expirationdate: "enddate" };
const KNOWN_BY_NORM = new Map(SAVIYNT_ATTRIBUTES.map((a) => [normKey(a), a]));
// status: exact | case (differs only by capitalisation) | suggest (differs by spaces/punctuation or is a common synonym) | unknown
export function matchHeader(name) {
  const t = String(name ?? "").trim();
  if (SAVIYNT_ATTRIBUTES.includes(t)) return { status: "exact", to: t };
  const lc = SAVIYNT_ATTRIBUTES.find((a) => a.toLowerCase() === t.toLowerCase());
  if (lc) return { status: "case", to: lc };
  const n = normKey(t), hit = KNOWN_BY_NORM.get(n) || KNOWN_BY_NORM.get(SYNONYMS[n]);
  return hit ? { status: "suggest", to: hit } : { status: "unknown" };
}
// A pasted first row "looks like headers" when at least half its cells are recognised attribute names.
export function looksLikeHeaderRow(cells) {
  const c = cells.map((x) => String(x ?? "").trim()).filter((x) => x !== "");
  if (!c.length || c.some((x) => /^\d{4}-\d{2}-\d{2}$|^\d{2}\/\d{2}\/\d{4}$|@/.test(x))) return false;
  return c.filter((x) => matchHeader(x).status !== "unknown").length >= Math.max(1, Math.ceil(c.length / 2));
}
// Fix capitalisation-only mismatches automatically; report the rest.
export function tidyHeaders(columns) {
  const fixed = [], suggest = [], unknown = [];
  const out = columns.map((c) => { const m = matchHeader(c);
    if (m.status === "case") { fixed.push({ from: c.trim(), to: m.to }); return m.to; }
    if (m.status === "suggest") suggest.push({ from: c.trim(), to: m.to });
    if (m.status === "unknown" && c.trim()) unknown.push(c.trim());
    return c.trim(); });
  return { columns: out, fixed, suggest, unknown };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const US_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const isDateCol = (c) => SAVIYNT_DATE_ATTRS.has(String(c).trim());
// Saviynt wants mm/dd/yyyy in the file; the tool takes yyyy-mm-dd. Values that aren't ISO dates pass through untouched.
export const isoToUs = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? "").trim()); return m ? `${m[2]}/${m[3]}/${m[1]}` : v; };
const p2 = (x) => String(x).padStart(2, "0");
export const usToIso = (v, order = "mdy") => { const m = US_RE.exec(String(v ?? "").trim()); return m ? (order === "dmy" ? `${m[3]}-${p2(m[2])}-${p2(m[1])}` : `${m[3]}-${p2(m[1])}-${p2(m[2])}`) : v; };
export function exportRows(columns, rows) { return rows.filter((r) => r.some((v) => String(v ?? "").trim() !== "")).map((r) => r.map((v, k) => (isDateCol(columns[k]) ? isoToUs(v) : v))); }
export function importRows(columns, rows, order = "mdy") { return rows.map((r) => r.map((v, k) => (isDateCol(columns[k]) ? usToIso(v, order) : v))); }
const validDate = (v) => { if (!DATE_RE.test(v)) return false; const d = new Date(v + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === v; };
const norm = (c) => c.trim().toLowerCase();

// Saviynt matches on username: a row with one updates that user (or creates it with that username if it doesn't exist yet);
// a row without one always creates a new user.
export function rowMode(columns, row) {
  const k = columns.findIndex((c) => norm(c) === "username");
  return k >= 0 && String(row[k] ?? "").trim() !== "" ? "update" : "create";
}

export function checkTable(columns, rows, { quietNoUsername = false } = {}) {
  const issues = [], byRow = rows.map(() => []);
  const add = (level, text, r) => { issues.push({ level, text, row: r }); if (r != null) byRow[r].push({ level, text }); };
  const lower = columns.map(norm);
  const uk = lower.indexOf("username");

  if (!columns.length) return { issues: [{ level: "warn", text: "No columns yet — add some above." }], modes: [], byRow, counts: { update: 0, create: 0 } };
  columns.forEach((c, k) => {
    if (c.trim() === "") add("bad", `Column ${k + 1} has no name.`);
    else if (lower.indexOf(lower[k]) !== k) add("bad", `Column "${c}" appears more than once.`);
    else { const m = matchHeader(c);
      if (m.status === "case") add("warn", `"${c}" should be written "${m.to}" — Saviynt attribute names are case-sensitive.`);
      else if (m.status === "suggest") add("warn", `"${c}" isn't a Saviynt attribute name — did you mean "${m.to}"?`);
      else if (m.status === "unknown") add("warn", `"${c}" isn't in the Saviynt attribute list used by the rule builder — fine if it's a custom column your import job maps, otherwise check the spelling.`); }
  });
  const enc = columns.filter((c) => [...ENCRYPTED_PROPS, ...HASHED_PROPS].some((p) => p.toLowerCase() === norm(c)));
  if (enc.length) add("info", `${enc.join(", ")} ${enc.length === 1 ? "is an encrypted/hashed property" : "are encrypted/hashed properties"} — the values in this file are plain text, so handle and delete the file accordingly.`);

  const isBlank = (r) => r.every((v) => String(v ?? "").trim() === "");
  const modes = rows.map((r) => (isBlank(r) ? null : rowMode(columns, r)));
  const counts = { update: modes.filter((m) => m === "update").length, create: modes.filter((m) => m === "create").length };
  if (rows.some((r) => !isBlank(r))) {
    if (uk < 0) add("info", "No username column — every row will create a new user.");
    else if (counts.update && counts.create) add("info", `${counts.update} row${counts.update === 1 ? "" : "s"} with a username (update, or create if it doesn't exist yet), ${counts.create} without (always create new).`);
    if (counts.create) { const absent = ["firstname", "lastname", "email"].filter((a) => !lower.includes(a)); if (absent.length) add("info", `New users will be created without ${absent.join(", ")} (no such column) — check your import job doesn't require them.`); }
    if (uk >= 0 && counts.create && !counts.update && !quietNoUsername) add("warn", "No row has a username — every row will create a new user. Add usernames if you meant to update existing users.");
  }

  const seen = new Map();
  rows.forEach((r, i) => {
    if (isBlank(r)) { if (rows.some((x) => !isBlank(x))) add("warn", "Row is completely empty — it is left out of the file.", i); return; }
    if (uk >= 0 && modes[i] === "update") {
      const u = String(r[uk]).trim().toLowerCase();
      if (seen.has(u)) add("bad", `Duplicate username "${r[uk].trim()}" (also row ${seen.get(u) + 1}).`, i); else seen.set(u, i);
    }
    columns.forEach((c, k) => {
      const v = String(r[k] ?? "");
      if (v !== v.trim() && v.trim() !== "") add("warn", `${c}: leading or trailing space in "${v}".`, i);
      if (SAVIYNT_DATE_ATTRS.has(c.trim()) && v.trim() !== "" && !validDate(v.trim())) add("warn", `${c}: "${v}" isn't a yyyy-mm-dd date — it will be written to the file as typed.`, i);
    });
    if (modes[i] === "create") {
      const blank = ["firstname", "lastname", "email"].filter((a) => { const k = lower.indexOf(a); return k >= 0 && String(r[k] ?? "").trim() === ""; });
      if (blank.length) add("info", `Creating a new user with blank ${blank.join(", ")} — check your import job allows that.`, i);
    }
  });
  return { issues, modes, byRow, counts };
}

// ---- bulk helpers ----
// Set one column to the same value on every row (or only where it's empty).
export function fillColumn(rows, k, value, onlyEmpty = false) {
  return rows.map((r) => { const n = [...r]; if (!onlyEmpty || String(n[k] ?? "").trim() === "") n[k] = value; return n; });
}
// Add one row per pasted username (one per line, blanks ignored, duplicates skipped). Adds a username column first if missing.
// A single untouched empty row is replaced rather than kept.
export function addUsernames(columns, rows, text, fill = null) {
  columns = [...columns]; rows = rows.map((r) => [...r]); fill = fill ? [...fill] : null;
  let uk = columns.findIndex((c) => c.trim().toLowerCase() === "username");
  if (uk < 0) { columns.unshift("username"); rows = rows.map((r) => ["", ...r]); if (fill) fill.unshift(""); uk = 0; }
  if (rows.length === 1 && rows[0].every((v, k) => String(v ?? "").trim() === "" || (fill && v === fill[k]))) rows = [];
  const have = new Set(rows.map((r) => String(r[uk] ?? "").trim().toLowerCase()).filter(Boolean));
  let added = 0, skipped = 0;
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const u = raw.trim(); if (!u) continue;
    if (have.has(u.toLowerCase())) { skipped++; continue; }
    have.add(u.toLowerCase()); const row = columns.map((_, k) => fill?.[k] ?? ""); row[uk] = u; rows.push(row); added++;
  }
  if (!rows.length) rows = [columns.map(() => "")];
  return { columns, rows, added, skipped };
}

// Columns typed or pasted into the Add box: split on commas, tabs, semicolons and new lines. Only Saviynt attributes are added (matched ignoring case;
// a short query such as 65 counts if it finds exactly one), each once, and not again if the table already has it.
export function parseColumnList(text, existing = [], attrs = SAVIYNT_ATTRIBUTES) {
  const have = new Set(existing.map((c) => String(c).trim().toLowerCase())), add = [], dupes = [], unknown = [];
  for (const raw of String(text ?? "").split(/[,;\t\r\n]+/)) {
    const t = raw.trim().replace(/^["']|["']$/g, "").trim(); if (!t) continue;
    let name = attrs.find((a) => a.toLowerCase() === t.toLowerCase());
    if (!name) { const r = rankOptions(t, attrs); if (r.length === 1) name = r[0]; }
    if (!name) { unknown.push(t); continue; }
    if (have.has(name.toLowerCase())) { dupes.push(name); continue; }
    have.add(name.toLowerCase()); add.push(name);
  }
  return { add, dupes, unknown };
}
