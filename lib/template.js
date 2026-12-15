// Column sets with fill values. A saved set stays a plain comma list of headers; when columns have defaults, a second line holds them (CSV, same order).
// Placeholders in a value: {today}, {today+60} or {today+60d}, {today+2m}, {today-1y} (yyyy-mm-dd, local date; d = days, m = months, y = years), {otherColumn} (that column's own default), and any other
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
const DATE_TOKEN = /^today(?:\s*([+-])\s*(\d+)\s*([dmy])?)?$/i;
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
// Months and years keep the day of the month, or the last day if the target month is shorter (31 Jan + 1m = 28 Feb).
export function shiftDate(today, sign, n, unit = "d") {
  const k = sign === "-" ? -1 : 1, y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  if (unit === "d") return new Date(y, m, d + k * n);
  const months = unit === "y" ? n * 12 : n, t = m + k * months, ty = y + Math.floor(t / 12), tm = ((t % 12) + 12) % 12;
  return new Date(ty, tm, Math.min(d, daysIn(ty, tm)));
}
function dateToken(t, today) {
  const m = DATE_TOKEN.exec(t.trim()); if (!m) return null;
  return isoLocal(m[1] ? shiftDate(today, m[1], Number(m[2]), (m[3] || "d").toLowerCase()) : today);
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
  const cols = new Set(columns.map(key)), v = {}, missing = new Map(), emptyRefs = [];
  Object.keys(vars).forEach((k) => { v[key(k)] = String(vars[k] ?? ""); });
  const resolve = (c, stack, top) => String(defaults[key(c)] ?? "").replace(/\{([^{}]+)\}/g, (all, raw) => {
    const t = raw.trim(), d = dateToken(t, today); if (d) return d;
    if (cols.has(key(t))) {
      if (stack.includes(key(t))) return all;
      const r = resolve(t, [...stack, key(t)], top);
      if (r === "" && !emptyRefs.some((e) => e.column === top && e.ref === t)) emptyRefs.push({ column: top, ref: columns.find((x) => key(x) === key(t)) });
      return r;
    }
    if (v[key(t)]) return v[key(t)];
    missing.set(key(t), t); return all;
  });
  return { values: columns.map((c) => resolve(c, [key(c)], c)), missing: [...missing.values()], emptyRefs };
}
