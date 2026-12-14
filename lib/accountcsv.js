// Saviynt "Upload Account" file (Admin > Identity Repository > Accounts > Actions > Upload Account).
// Columns follow Saviynt's documentation and a working file: ACCOUNT NAME, ENDPOINT NAME, STATUS, then optional USER NAME, OWNER TYPE, OWNER USER, OWNER RANK, OPERATION,
// entitlement type columns (the header is the entitlement type's own name, e.g. Groups or Roles; the cells are entitlement values) and CUSTOM PROPERTY1..n.
import { toCsv } from "./csv.js";
import { dateStamp, safeName } from "./filename.js";

export const FIXED_COLUMNS = [
  { key: "username", docs: "USER NAME", compact: "USERNAME", hint: "User that already exists in Saviynt; leave empty for an account with no user" },
  { key: "accountname", docs: "ACCOUNT NAME", compact: "ACCOUNTNAME", hint: "Account name for the user" },
  { key: "endpoint", docs: "ENDPOINT NAME", compact: "ENDPOINTNAME", hint: "Endpoint name; it must belong to the security system you pick in the upload dialog" },
  { key: "status", docs: "STATUS", compact: "STATUS", hint: "1 active, 2 inactive, 3 decommission active, 4 decommission inactive, or a named status" },
  { key: "ownertype", docs: "OWNER TYPE", compact: "OWNERTYPE", hint: "User or User Group" },
  { key: "owneruser", docs: "OWNER USER", compact: "OWNERUSER", hint: "Owner's user name" },
  { key: "ownerrank", docs: "OWNER RANK", compact: "OWNERRANK", hint: "1 to 5, or 26 primary certifier, 27 secondary certifier" },
  { key: "operation", docs: "OPERATION", compact: "OPERATION", hint: "add, update or delete the owner" },
];
export const DEFAULT_COLUMNS = ["accountname", "endpoint", "status"];
export const STATUS_VALUES = ["1", "2", "3", "4", "Manually Suspended", "Manually Provisioned", "SUSPENDED FROM IMPORT SERVICE"];
export const STATUS_LABELS = { 1: "1 - Active", 2: "2 - Inactive", 3: "3 - Decommission active", 4: "4 - Decommission inactive" };
export const OWNER_TYPES = ["User", "User Group"];
export const OPERATIONS = ["add", "update", "delete"];
export const OWNER_RANKS = ["1", "2", "3", "4", "5", "26", "27"];

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const isCustom = (key) => /^customproperty\d+$/.test(key);
export const isEntitlement = (key) => key.startsWith("ent:");
export const entKey = (name) => `ent:${String(name).trim()}`;
export const customKey = (n) => `customproperty${n}`;

// Header text for a column. style "docs" = as Saviynt's documentation writes them (USER NAME); "compact" = no spaces (USERNAME).
export function headerFor(key, style = "docs") {
  const f = FIXED_COLUMNS.find((c) => c.key === key);
  if (f) return style === "compact" ? f.compact : f.docs;
  const m = /^customproperty(\d+)$/.exec(key);
  if (m) return style === "compact" ? `CUSTOMPROPERTY${m[1]}` : `CUSTOM PROPERTY${m[1]}`;
  return isEntitlement(key) ? key.slice(4) : key;
}
export const labelFor = (key) => headerFor(key, "docs");

// Work out which column a file's header means ("User Name", "USERNAME", "endpointname" all work). Returns null when it isn't one we know.
export function keyFor(header) {
  const n = norm(header);
  if (n === "endpointname" || n === "endpoint") return "endpoint";
  if (n === "accountstatus") return "status";
  if (n === "user" || n === "usernames") return "username";
  const f = FIXED_COLUMNS.find((c) => norm(c.docs) === n || c.compact === String(header).trim().toUpperCase());
  if (f) return f.key;
  const m = /^customproperty(\d+)$/.exec(n);
  return m ? customKey(Number(m[1])) : null;
}

// Standard columns first, then entitlement type columns (kept in the order given), then custom properties by number.
const order = (key) => { const i = FIXED_COLUMNS.findIndex((c) => c.key === key); return i >= 0 ? i : isEntitlement(key) ? 50 : 100 + Number(key.replace(/\D/g, "")); };
export const sortColumns = (cols) => [...cols].sort((a, b) => order(a) - order(b));

// A parsed grid (first row = headers) into columns (keys) and rows. A header that isn't one of the standard columns is an entitlement type (Groups, Roles...) and is kept as one; listed in `entitlements`.
export function parseAccountGrid(grid) {
  if (!grid.length) return { columns: [], rows: [], entitlements: [] };
  const heads = grid[0].map((x) => x.trim()), keys = heads.map((x) => (x ? keyFor(x) || entKey(x) : null)), entitlements = heads.filter((x, i) => keys[i] && isEntitlement(keys[i]));
  const seen = new Set(), use = [];
  keys.forEach((k, i) => { if (k && !seen.has(k)) { seen.add(k); use.push([k, i]); } });
  use.sort((a, b) => order(a[0]) - order(b[0]));
  const columns = use.map(([k]) => k);
  const rows = grid.slice(1).filter((r) => r.some((v) => String(v ?? "").trim() !== "")).map((r) => use.map(([, i]) => String(r[i] ?? "").trim()));
  return { columns, rows, entitlements };
}

const get = (columns, row, key) => { const k = columns.indexOf(key); return k < 0 ? "" : String(row[k] ?? "").trim(); };
const blankRow = (r) => r.every((v) => String(v ?? "").trim() === "");
const ci = (list, v) => list.some((x) => x.toLowerCase() === String(v).toLowerCase());

// Problems Saviynt would trip over. level: bad (will fail or be skipped), warn (check it), info.
export function checkAccounts(columns, rows) {
  const issues = [], seen = new Map(); let used = 0;
  rows.forEach((r, i) => {
    if (blankRow(r)) return; used++;
    const v = (k) => get(columns, r, k), add = (level, text) => issues.push({ row: i, level, text });
    if (!columns.includes("accountname") || !v("accountname")) add("bad", "Account name is empty.");
    if (!columns.includes("endpoint") || !v("endpoint")) add("bad", "Endpoint is empty. Saviynt needs an endpoint on every row.");
    if (!columns.includes("status") || !v("status")) add("bad", "Status is empty. Use 1, 2, 3, 4 or one of the named statuses.");
    else if (!ci(STATUS_VALUES, v("status"))) add("bad", `Status "${v("status")}" isn't one Saviynt accepts (${STATUS_VALUES.join(", ")}).`);
    if ((columns.includes("username") || columns.includes("owneruser")) && !v("username") && !v("owneruser")) add("warn", "No user name and no owner, so the account would be uploaded without anyone attached to it.");
    if (v("ownertype") && !ci(OWNER_TYPES, v("ownertype"))) add("bad", `Owner type "${v("ownertype")}" must be User or User Group.`);
    if (v("owneruser") && !v("ownertype")) add("warn", "Owner user is set but owner type is empty (Saviynt may treat it as a User Group).");
    if (v("ownerrank") && !OWNER_RANKS.includes(v("ownerrank"))) add("bad", `Owner rank "${v("ownerrank")}" must be 1 to 5, or 26 / 27.`);
    if (v("operation") && !ci(OPERATIONS, v("operation"))) add("bad", `Operation "${v("operation")}" must be add, update or delete.`);
    if (v("operation") && !v("owneruser")) add("info", "Operation only applies to account owners, and there's no owner user on this row.");
    const key = `${v("endpoint").toLowerCase()}|${v("accountname").toLowerCase()}`;
    if (v("accountname") && v("endpoint")) { if (seen.has(key)) add("warn", `Same endpoint and account name as row ${seen.get(key) + 1}.`); else seen.set(key, i); }
  });
  const bad = issues.filter((x) => x.level === "bad").length;
  return { issues, used, bad };
}

export const buildAccountCsv = (columns, rows, { style = "docs", eol = "\r\n", bom = false } = {}) =>
  toCsv(columns.map((k) => headerFor(k, style)), rows.filter((r) => !blankRow(r)).map((r) => r.map((v) => String(v ?? "").trim())), { eol, bom });

// One row per user name (blank lines and duplicates skipped). Existing rows are kept.
export function addUsernameRows(columns, rows, text, { sameAccountName = true } = {}) {
  columns = [...columns]; rows = rows.map((r) => [...r]);
  const need = ["username", ...(sameAccountName ? ["accountname"] : [])];
  for (const k of need) if (!columns.includes(k)) { columns.push(k); rows.forEach((r) => r.push("")); }
  const sorted = sortColumns(columns), map = sorted.map((k) => columns.indexOf(k));
  rows = rows.map((r) => map.map((i) => r[i])); columns = sorted;
  const ui = columns.indexOf("username"), ai = columns.indexOf("accountname");
  const have = new Set(rows.map((r) => String(r[ui] ?? "").trim().toLowerCase()).filter(Boolean));
  if (rows.length && rows.every(blankRow)) rows = [];
  let added = 0, skipped = 0;
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const u = raw.trim(); if (!u) continue;
    if (have.has(u.toLowerCase())) { skipped++; continue; }
    have.add(u.toLowerCase()); const row = columns.map(() => ""); row[ui] = u; if (sameAccountName && ai >= 0) row[ai] = u; rows.push(row); added++;
  }
  return { columns, rows, added, skipped };
}

export function generatedFileName(columns, rows, date = new Date()) {
  const used = rows.filter((r) => !blankRow(r)), eps = new Set(used.map((r) => get(columns, r, "endpoint").toLowerCase()).filter(Boolean));
  const ep = eps.size === 1 ? safeName([...eps][0], "") : "";
  return ["saviynt-accounts", ep, dateStamp(date)].filter(Boolean).join("-");
}
