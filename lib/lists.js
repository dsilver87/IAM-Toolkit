// List compare and line tools. Pure functions, no DOM.

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Items are split on new lines, plus any extra separators in `splitOn` (for example [",", ";", "\t", " ", "|"]).
// splitCommas is the older shortcut for comma, semicolon and tab.
export function splitItems(text, { splitCommas = false, splitOn = [], trim = true } = {}) {
  const extra = [...new Set([...(splitCommas ? [",", ";", "\t"] : []), ...splitOn].filter((s) => s !== "" && s != null))];
  const re = extra.length ? new RegExp("(?:\\r?\\n|" + extra.map(escRe).join("|") + ")+") : /\r?\n/;
  const parts = String(text ?? "").split(re);
  return (trim ? parts.map((p) => p.trim()) : parts).filter((p) => p.trim() !== "");
}

const keyOf = (item, ignoreCase) => (ignoreCase ? item.toLowerCase() : item);

function uniqueMap(items, ignoreCase) {
  const map = new Map(), dupes = [];
  for (const it of items) {
    const k = keyOf(it, ignoreCase);
    if (map.has(k)) dupes.push(it); else map.set(k, it);
  }
  return { map, dupes };
}

// Compare two lists. Results keep the order of first appearance and the original text of the first match.
export function compareLists(aText, bText, { ignoreCase = true, splitCommas = false, splitOn = [] } = {}) {
  const a = uniqueMap(splitItems(aText, { splitCommas, splitOn }), ignoreCase);
  const b = uniqueMap(splitItems(bText, { splitCommas, splitOn }), ignoreCase);
  const onlyA = [], both = [], onlyB = [], union = [];
  for (const [k, v] of a.map) { (b.map.has(k) ? both : onlyA).push(v); union.push(v); }
  for (const [k, v] of b.map) { if (!a.map.has(k)) { onlyB.push(v); union.push(v); } }
  return {
    onlyA, onlyB, both, union, either: [...onlyA, ...onlyB],
    countA: a.map.size, countB: b.map.size, dupesA: a.dupes, dupesB: b.dupes,
  };
}

// ---- line tools (each takes and returns text) ----
const lines = (t) => String(t ?? "").split(/\r?\n/);
const cmp = (x, y) => x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });

const mapLines = (t, fn) => lines(t).map((l) => (l.trim() === "" ? l : fn(l))).join("\n");
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
// Words of a line for the identifier styles: split on anything that isn't a letter or digit, and where camelCase changes case
const wordsOf = (l) => l.replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Capitalise after a space, hyphen, bracket or slash, and handle Mc and O' prefixes. Not Mac (Mackenzie) or van der.
const titleLine = (l) => l.toLowerCase()
  .replace(/(^|[\s\-(/])(\p{L})/gu, (m, p, c) => p + c.toUpperCase())
  .replace(/\b(Mc)(\p{Ll})/gu, (m, p, c) => p + c.toUpperCase())
  .replace(/\b(O')(\p{Ll})/gu, (m, p, c) => p + c.toUpperCase());

export const LINE_TOOLS = {
  sortAsc: (t) => lines(t).sort(cmp).join("\n"),
  sortDesc: (t) => lines(t).sort((x, y) => cmp(y, x)).join("\n"),
  reverse: (t) => lines(t).reverse().join("\n"),
  dedupe: (t, { ignoreCase = true } = {}) => [...uniqueMap(lines(t).filter((l) => l.trim() !== ""), ignoreCase).map.values()].join("\n"),
  trim: (t) => lines(t).map((l) => l.trim()).join("\n"),
  removeBlank: (t) => lines(t).filter((l) => l.trim() !== "").join("\n"),
  lower: (t) => String(t ?? "").toLowerCase(),
  upper: (t) => String(t ?? "").toUpperCase(),
  title: (t) => mapLines(t, titleLine),
  sentence: (t) => mapLines(t, (l) => { const x = l.toLowerCase(); return x.replace(/\p{L}/u, (c) => c.toUpperCase()); }),
  snake: (t) => mapLines(t, (l) => wordsOf(l).map((w) => w.toLowerCase()).join("_")),
  kebab: (t) => mapLines(t, (l) => wordsOf(l).map((w) => w.toLowerCase()).join("-")),
  camel: (t) => mapLines(t, (l) => wordsOf(l).map((w, i) => (i ? cap(w) : w.toLowerCase())).join("")),
  pascal: (t) => mapLines(t, (l) => wordsOf(l).map(cap).join("")),
  upperSnake: (t) => mapLines(t, (l) => wordsOf(l).map((w) => w.toUpperCase()).join("_")),
  sortNumDesc: (t) => { const n = (l) => { const v = parseFloat(l.replace(/,/g, "")); return Number.isNaN(v) ? null : v; }; return lines(t).map((l, i) => ({ l, i, v: n(l) })).sort((x, y) => (x.v === null) - (y.v === null) || (x.v !== null ? y.v - x.v : 0) || x.i - y.i).map((o) => o.l).join("\n"); },   // numbers high to low, lines that are not numbers stay at the end
  sortNum: (t) => { const n = (l) => { const v = parseFloat(l.replace(/,/g, "")); return Number.isNaN(v) ? null : v; }; return lines(t).map((l, i) => ({ l, i, v: n(l) })).sort((x, y) => (x.v === null) - (y.v === null) || (x.v !== null ? x.v - y.v : 0) || x.i - y.i).map((o) => o.l).join("\n"); },
  sortLen: (t) => lines(t).sort((x, y) => x.length - y.length || cmp(x, y)).join("\n"),
};

export function listStats(text, { ignoreCase = true, splitOn = [] } = {}) {
  const items = splitItems(text, { splitOn });
  const { map, dupes } = uniqueMap(items, ignoreCase);
  return { total: items.length, unique: map.size, duplicates: dupes.length };
}

// ---- SQL list: values for an IN (...) clause ----
// values: text (one per line) or an array. Trims, skips blanks, drops a quote or trailing comma that was already pasted in, and (dedupe) keeps the first of each.
// quote: wrap each value in single quotes, doubling any apostrophe inside it. brackets: wrap in ( ). multiline: one value per line. chunk: split into lists of at most this many values (0 = one list).
export function sqlList(values, { quote = true, brackets = true, multiline = false, dedupe = true, ignoreCase = true, chunk = 0 } = {}) {
  const raw = Array.isArray(values) ? values : String(values ?? "").split(/\r?\n/);
  let items = raw.map((v) => String(v ?? "").trim().replace(/,$/, "").trim().replace(/^'(.*)'$/s, (_, x) => x.replace(/''/g, "'")).replace(/^"(.*)"$/s, "$1")).filter((v) => v !== "");
  if (dedupe) items = [...uniqueMap(items, ignoreCase).map.values()];
  const fmt = (v) => (quote ? `'${v.replace(/'/g, "''")}'` : v);
  const size = chunk > 0 ? chunk : items.length || 1, lists = [];
  for (let i = 0; i < items.length; i += size) {
    const part = items.slice(i, i + size).map(fmt);
    if (multiline) lists.push(brackets ? `(\n${part.map((p) => "  " + p).join(",\n")}\n)` : part.join(",\n"));
    else lists.push(brackets ? `(${part.join(",")})` : part.join(","));
  }
  return { text: lists.join("\n\n"), count: items.length, lists: lists.length };
}
