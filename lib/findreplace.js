// Find and replace on every line of a list, plus saved find/replace presets.

const nl = /\r?\n/;
// opts: { find, repl, regex, ignoreCase }. Works line by line, so ^ and $ mean the start and end of each line.
// Returns { text, lines (changed), count (replacements), sample: [before, after] | null, error? }.
export function replaceLines(text, { find = "", repl = "", regex = false, ignoreCase = false } = {}) {
  if (!find) return { text, lines: 0, count: 0, sample: null };
  let re;
  try { re = new RegExp(regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g" + (ignoreCase ? "i" : "")); }
  catch (e) { return { text, lines: 0, count: 0, sample: null, error: `That isn't a valid pattern: ${String(e.message).replace(/^Invalid regular expression: /, "").replace(/^\/.*\/[a-z]*: /, "")}` }; }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let lines = 0, count = 0, sample = null;
  const fn = regex ? repl : () => repl;   // plain text: $ in the replacement is just a $
  const out = text.split(nl).map((line) => {
    let n = 0;
    const next = line.replace(re, (...m) => { n++; return typeof fn === "function" ? fn() : expand(repl, m); });
    if (next !== line) { lines++; count += n; if (!sample) sample = [line, next]; }
    return next;
  });
  return { text: out.join(eol), lines, count, sample };
}
// JS-style replacement tokens: $1..$99, $& (whole match), $$ (a dollar sign)
function expand(repl, m) {
  const hasGroups = typeof m[m.length - 1] === "object";
  const groups = m.slice(0, hasGroups ? -3 : -2);   // [match, g1, g2, ...]
  return repl.replace(/\$(\$|&|\d{1,2})/g, (t, k) => (k === "$" ? "$" : k === "&" ? groups[0] : groups[+k] !== undefined ? groups[+k] : t));
}

export const MAX_FIND_PRESETS = 30;
export const cleanPresetName = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 40);
export function cleanFindPreset(p) {
  if (!p || typeof p !== "object") return null;
  const name = cleanPresetName(p.name), find = typeof p.find === "string" ? p.find.slice(0, 500) : "";
  if (!name || !find) return null;
  return { name, find, repl: typeof p.repl === "string" ? p.repl.slice(0, 500) : "", regex: p.regex === true, ic: p.ic === true };
}
export function cleanFindPresets(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const p of list) { const c = cleanFindPreset(p); if (!c || seen.has(c.name.toLowerCase())) continue; seen.add(c.name.toLowerCase()); out.push(c); if (out.length >= MAX_FIND_PRESETS) break; }
  return out;
}
// Add incoming presets whose name isn't already used, up to the limit.
export function mergeFindPresets(existing, incoming) {
  const out = cleanFindPresets(existing); let added = 0;
  for (const p of cleanFindPresets(incoming)) { if (out.length >= MAX_FIND_PRESETS) break; if (!out.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) { out.push(p); added++; } }
  return { list: out, added };
}
// What a new install starts with. They are ordinary presets: rename, change or delete them.
export const STARTER_PRESETS = [
  { name: "Text inside ( )", find: "^.*\\((.*)\\)\\s*$", repl: "$1", regex: true, ic: false },
  { name: "Text before (", find: "\\s*\\(.*$", repl: "", regex: true, ic: false },
];
