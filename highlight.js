import { h } from "./builder.js";

export function highlightJson(json) {
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+\.?\d*(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])/g;
  const out = []; let last = 0, m;
  while ((m = re.exec(json))) {
    if (m.index > last) out.push(json.slice(last, m.index));
    const [, str, colon, num, kw, p] = m;
    if (str !== undefined) { out.push(h("span", { class: colon ? "j-key" : "j-str" }, str)); if (colon) out.push(h("span", { class: "j-p" }, colon)); }
    else if (num !== undefined) out.push(h("span", { class: "j-num" }, num));
    else if (kw !== undefined) out.push(h("span", { class: "j-kw" }, kw));
    else out.push(h("span", { class: "j-p" }, p));
    last = m.index + m[0].length;
  }
  out.push(json.slice(last)); return out;
}

// CSV in the style of the Rainbow CSV editor extension: each column has its own colour, the header row is bold, the commas are muted, and a trailing "… (N rows in total)" note is dimmed.
export function highlightCsv(text, headerRows = 1) {
  const out = [];
  String(text).split("\n").forEach((line, li, all) => {
    if (li) out.push("\n");
    const cr = line.endsWith("\r") ? "\r" : "", body = cr ? line.slice(0, -1) : line;
    if (body.startsWith("…")) { out.push(h("span", { class: "csvp" }, body)); return; }
    const re = /("(?:[^"]|"")*"|[^,]*)(,|$)/g; let m, k = 0, pos = 0;
    while (pos <= body.length && (m = re.exec(body)) && (m[0] !== "" || pos < body.length)) {
      if (m[1] !== "") out.push(h("span", { class: "csvc" + (k % 8) + (li < headerRows ? " csvh" : "") }, m[1]));
      if (m[2]) out.push(h("span", { class: "csvp" }, ","));
      k++; pos = re.lastIndex; if (!m[2]) break;
    }
    if (cr) out.push(cr);
  });
  return out;
}
