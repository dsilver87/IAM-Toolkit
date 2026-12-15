// Column sets with default values. A saved set stays a plain comma list of headers; when columns have defaults, a second line holds them (CSV, same order).
// Placeholders in a default: {today}, {today+60}, {today-7} (yyyy-mm-dd, local date), {otherColumn} (that column's own default), and any other
// {name} is a value you type once (e.g. {ticket}).
import { parseCsv } from "./csv.js";

const q = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const key = (c) => String(c).trim().toLowerCase();

export function parseSet(text) {
  const g = parseCsv(String(text ?? "").replace(/^﻿/, "").trim());
  const head = g[0] || [], vals = g[1] || [], columns = [], defaults = {};
  head.forEach((c, k) => { const name = String(c).trim(); if (!name) return; columns.push(name); const v = String(vals[k] ?? ""); if (v !== "") defaults[key(name)] = v; });
  return { columns, defaults };
}

export function serializeSet(columns, defaults = {}) {
  const used = columns.some((c) => (defaults[key(c)] ?? "") !== "");
  const head = columns.map(q).join(",");
  return used ? head + "\n" + columns.map((c) => q(defaults[key(c)] ?? "")).join(",") : head;
}

export const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const DATE_TOKEN = /^today(?:\s*([+-])\s*(\d+))?$/i;
function dateToken(t, today) {
  const m = DATE_TOKEN.exec(t.trim()); if (!m) return null;
  const n = m[1] ? (m[1] === "-" ? -1 : 1) * Number(m[2]) : 0;
  return isoLocal(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));
}

// Names of the values you type, in order of first use (case-insensitive, shown as first written).
export function templateVars(columns, defaults = {}) {
  const cols = new Set(columns.map(key)), seen = new Map();
  for (const c of columns) for (const m of String(defaults[key(c)] ?? "").matchAll(/\{([^{}]+)\}/g)) {
    const t = m[1].trim(); if (DATE_TOKEN.test(t) || cols.has(key(t)) || seen.has(key(t))) continue; seen.set(key(t), t);
  }
  return [...seen.values()];
}

// One value per column ("" where there's no default). missing = typed values still empty; those placeholders are left as written.
export function expandDefaults(columns, defaults = {}, vars = {}, today = new Date()) {
  const cols = new Set(columns.map(key)), v = {}, missing = new Map();
  Object.keys(vars).forEach((k) => { v[key(k)] = String(vars[k] ?? ""); });
  const resolve = (c, stack) => String(defaults[key(c)] ?? "").replace(/\{([^{}]+)\}/g, (all, raw) => {
    const t = raw.trim(), d = dateToken(t, today); if (d) return d;
    if (cols.has(key(t))) return stack.includes(key(t)) ? all : resolve(t, [...stack, key(t)]);
    if (v[key(t)]) return v[key(t)];
    missing.set(key(t), t); return all;
  });
  return { values: columns.map((c) => resolve(c, [key(c)])), missing: [...missing.values()] };
}
