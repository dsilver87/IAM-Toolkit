import { h } from "./builder.js";

// "File name" box for CSV downloads. Leave it blank and the tool generates a name (shown greyed in the box).
// The input is created once and reused, so redrawing the surrounding panel doesn't lose focus or the typed name.
export function fileNameField({ onInput, compact = false } = {}) {
  const inp = h("input", { class: "mono", style: compact ? "" : "width:280px;max-width:100%", spellcheck: "false", maxlength: "100", "aria-label": "File name for the download", title: "Leave blank to use the generated name", placeholder: "generated name",
    oninput: () => onInput && onInput() });
  if (compact) return { el: h("label", { class: "fname-joined" }, inp, h("span", {}, ".csv")), value: () => inp.value, setPlaceholder: (s) => { inp.placeholder = String(s).replace(/\.csv$/, ""); } };
  const el = h("label", { class: "line fname", style: "margin:6px 0 0" }, h("span", { class: "hint" }, "File name"), inp, h("span", { class: "hint" }, ".csv"));
  return { el, value: () => inp.value, setPlaceholder: (s) => { inp.placeholder = String(s).replace(/\.csv$/, ""); } };
}
