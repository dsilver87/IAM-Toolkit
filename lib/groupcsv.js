// Entra "Bulk operations > Import / Remove members" CSV. One column, the exact downloaded header, UTF-8 with BOM, CRLF, no example row.
import { parseCsv } from "./csv.js";

export const MEMBER_HEADER = "Member object ID or user principal name [memberObjectIdOrUpn] Required";
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPN = /^[^\s@;,"]+@[^\s@;,"]+\.[^\s@;,"]+$/;
export const classify = (v) => (GUID.test(v) ? "id" : UPN.test(v) ? "upn" : "bad");

const WANTED = /member object id|userprincipalname|^upn$|^object ?id$|^id$/i;

// Pull member identifiers out of pasted text or a file: a single column, a list separated by commas/semicolons, or an Entra "Download members" export.
export function parseMembers(text) {
  const grid = parseCsv(String(text ?? "").replace(/;/g, ","), ",");
  if (!grid.length) return [];
  const head = grid[0].map((c) => c.trim()), at = head.findIndex((c) => WANTED.test(c));
  const isHeaderRow = at >= 0;
  const cells = isHeaderRow ? grid.slice(1).map((r) => r[at] ?? "") : grid.flat();
  return cells.map((c) => c.trim()).filter((c) => c && !/^example:/i.test(c));
}

export function analyze(text) {
  const seen = new Set(), valid = [], invalid = []; let dups = 0;
  for (const v of parseMembers(text)) {
    if (classify(v) === "bad") { invalid.push(v); continue; }
    const k = v.toLowerCase();
    if (seen.has(k)) { dups++; continue; }
    seen.add(k); valid.push(v);
  }
  return { valid, invalid, dups };
}

export const buildCsv = (list) => [MEMBER_HEADER, ...list].join("\r\n");   // the template has no trailing newline

export function splitList(list, n) {
  const size = Number.isInteger(n) && n >= 2 ? n : 0;
  if (!size || list.length <= size) return [list];
  const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  const last = out[out.length - 1];
  if (last.length === 1 && out.length > 1) out.pop(), out[out.length - 1].push(last[0]);   // Entra needs at least two members per file, so a lone leftover joins the previous file
  return out;
}

const slug = (s) => String(s ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export function fileName(group, mode, part, parts) {
  const base = [slug(group), mode === "remove" ? "remove" : "add", "members"].filter(Boolean).join("-");
  return `${base}${parts > 1 ? `-${part}-of-${parts}` : ""}.csv`;
}
