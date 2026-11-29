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
