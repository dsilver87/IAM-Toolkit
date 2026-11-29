// List compare and line tools. Pure functions, no DOM.

export function splitItems(text, { splitCommas = false, trim = true } = {}) {
  const parts = String(text ?? "").split(splitCommas ? /[\r\n,;\t]+/ : /\r?\n/);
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
export function compareLists(aText, bText, { ignoreCase = true, splitCommas = false } = {}) {
  const a = uniqueMap(splitItems(aText, { splitCommas }), ignoreCase);
  const b = uniqueMap(splitItems(bText, { splitCommas }), ignoreCase);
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

export const LINE_TOOLS = {
  sortAsc: (t) => lines(t).sort(cmp).join("\n"),
  sortDesc: (t) => lines(t).sort((x, y) => cmp(y, x)).join("\n"),
  reverse: (t) => lines(t).reverse().join("\n"),
  dedupe: (t, { ignoreCase = true } = {}) => [...uniqueMap(lines(t).filter((l) => l.trim() !== ""), ignoreCase).map.values()].join("\n"),
  trim: (t) => lines(t).map((l) => l.trim()).join("\n"),
  removeBlank: (t) => lines(t).filter((l) => l.trim() !== "").join("\n"),
  lower: (t) => String(t ?? "").toLowerCase(),
  upper: (t) => String(t ?? "").toUpperCase(),
};

export function listStats(text, { ignoreCase = true } = {}) {
  const items = lines(text).map((l) => l.trim()).filter(Boolean);
  const { map, dupes } = uniqueMap(items, ignoreCase);
  return { total: items.length, unique: map.size, duplicates: dupes.length };
}
