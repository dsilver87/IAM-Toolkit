// JSON format / minify / validate with line and column for errors. Pure functions.

function lineCol(text, pos) {
  const before = text.slice(0, pos);
  const line = before.split("\n").length, col = pos - before.lastIndexOf("\n");
  return { line, col };
}

// Small strict JSON checker used only to find WHERE and WHY parsing fails, so the message and
// position are the same in every browser. Throws { msg, pos }.
function locateError(text) {
  let i = 0;
  const fail = (msg, pos = i) => { throw { msg, pos }; };
  const ws = () => { while (i < text.length && " \t\n\r".includes(text[i])) i++; };
  const lit = (word) => { if (text.startsWith(word, i)) i += word.length; else fail(`Unexpected character '${text[i]}'`); };
  const str = () => {
    i++;
    while (i < text.length) {
      const c = text[i];
      if (c === '"') { i++; return; }
      if (c === "\\") {
        const n = text[i + 1];
        if (n === "u") { if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail("Invalid \\u escape in string", i); i += 6; }
        else if (n !== undefined && '"\\/bfnrt'.includes(n)) i += 2;
        else fail("Invalid escape sequence in string", i);
      } else if (c < " ") fail("Unescaped control character (like a line break) inside a string", i);
      else i++;
    }
    fail("Unterminated string", text.length);
  };
  const num = () => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m) fail("Invalid number"); i += m[0].length;
  };
  const value = () => {
    ws();
    if (i >= text.length) fail("Unexpected end of JSON", text.length);
    const c = text[i];
    if (c === "{") {
      i++; ws();
      if (text[i] === "}") { i++; return; }
      for (;;) {
        ws();
        if (text[i] !== '"') fail(i >= text.length ? "Unexpected end of JSON" : text[i] === "'" ? "JSON strings use double quotes, not single quotes" : `Expected a "quoted" property name but found '${text[i]}'`);
        str(); ws();
        if (text[i] !== ":") fail(i >= text.length ? "Unexpected end of JSON" : `Expected ':' after the property name but found '${text[i]}'`);
        i++; value(); ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "}") { i++; return; }
        fail(i >= text.length ? "Unexpected end of JSON" : `Expected ',' or '}' but found '${text[i]}'`);
      }
    }
    if (c === "[") {
      i++; ws();
      if (text[i] === "]") { i++; return; }
      for (;;) {
        value(); ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "]") { i++; return; }
        fail(i >= text.length ? "Unexpected end of JSON" : `Expected ',' or ']' but found '${text[i]}'`);
      }
    }
    if (c === '"') return str();
    if (c === "-" || (c >= "0" && c <= "9")) return num();
    if (c === "t") return lit("true");
    if (c === "f") return lit("false");
    if (c === "n") return lit("null");
    fail(c === "'" ? "JSON strings use double quotes, not single quotes" : `Unexpected character '${c}'`);
  };
  value(); ws();
  if (i < text.length) fail(`Unexpected extra content '${text[i]}' after the JSON value`);
  return null;
}

export function parseJson(text) {
  try { return { value: JSON.parse(text) }; }
  catch (e) {
    try { locateError(text); } catch (err) {
      if (err && typeof err.pos === "number") return { error: err.msg, ...lineCol(text, err.pos) };
    }
    return { error: String(e.message || e) };
  }
}

export function sortKeysDeep(v) {
  if (Array.isArray(v)) return v.map(sortKeysDeep);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort((a, b) => a.localeCompare(b)).map((k) => [k, sortKeysDeep(v[k])]));
  return v;
}

export function formatJson(text, { indent = 2, sortKeys = false } = {}) {
  const r = parseJson(text);
  if (r.error) return r;
  const value = sortKeys ? sortKeysDeep(r.value) : r.value;
  return { text: JSON.stringify(value, null, indent === "tab" ? "\t" : indent), value };
}

export function minifyJson(text, { sortKeys = false } = {}) {
  const r = parseJson(text);
  if (r.error) return r;
  return { text: JSON.stringify(sortKeys ? sortKeysDeep(r.value) : r.value), value: r.value };
}

export function jsonStats(value) {
  const type = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
  let depth = 0, keys = 0;
  (function walk(v, d) {
    depth = Math.max(depth, d);
    if (Array.isArray(v)) v.forEach((x) => walk(x, d + 1));
    else if (v && typeof v === "object") { keys += Object.keys(v).length; Object.values(v).forEach((x) => walk(x, d + 1)); }
  })(value, 0);
  const top = Array.isArray(value) ? `${value.length} item(s)` : value && typeof value === "object" ? `${Object.keys(value).length} top-level key(s)` : "";
  return { type, top, keys, depth };
}
