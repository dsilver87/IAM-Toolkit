import { createStatus } from "./status.js";
import { chip as toggleChip } from "./chips.js";
import { h } from "./builder.js";
import { outputBar } from "./outputbar.js";
import { generatePassword, estimateEntropyBits, entropyLabel, buildCharset } from "./lib/password.js";

const LS = "pwOptions";
const DEFAULTS = { length: 16, count: 1, lower: true, upper: true, numbers: true, symbols: true, excludeAmbiguous: false, min: { lower: 1, upper: 1, numbers: 1, symbols: 1 }, maxSymbols: "" };
const TONE = { err: "var(--err)", warn: "var(--warn)", good: "var(--acc-t)", ok: "var(--ok)" };

const copyBtn = (text, label = "Copy") => h("button", { class: "btn", onclick: (ev) => {
  navigator.clipboard.writeText(text); const b = ev.target; b.textContent = "Copied"; setTimeout(() => (b.textContent = label), 900);
} }, label);

export function createPasswordView() {
  let o = { ...DEFAULTS };
  try { { const s = JSON.parse(localStorage.getItem(LS) || "{}"); o = { ...DEFAULTS, ...s, min: { ...DEFAULTS.min, ...(s.min || {}) } }; } } catch {}
  let list = [], error = "";

  const root = h("div"), optsEl = h("div", { class: "panel" }), outEl = h("div");
  const num = (v, lo, hi, d) => Math.min(Math.max(Number(v) || d, lo), hi);
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch {} };

  function generate() {
    try {
      const opts = { ...o, length: num(o.length, 4, 128, 16) };
      list = Array.from({ length: num(o.count, 1, 20, 1) }, () => generatePassword(opts));
      error = "";
    } catch (e) { list = []; error = e.message; }
    drawOut();
  }

  const small = (value, on, ph = "") => h("input", { type: "number", min: 0, max: 128, value, placeholder: ph, style: `width:${ph ? 66 : 52}px`,
    oninput: (e) => { on(e.target.value); save(); generate(); } });
  const check = (key, text, extra) => h("div", { class: "line" },
    h("span", { class: "grow" }, toggleChip(text, o[key], (v) => { o[key] = v; save(); drawOpts(); generate(); })),
    o[key] && o.min && key in o.min ? h("span", { class: "hint" }, "min") : null,
    o[key] && o.min && key in o.min ? small(o.min[key], (v) => (o.min[key] = v === "" ? 0 : Number(v))) : null,
    o[key] ? extra : null);
  const number = (key, lo, hi) => h("input", { type: "number", min: lo, max: hi, value: o[key], style: "width:80px",
    oninput: (e) => { o[key] = e.target.value; save(); drawEntropy(); generate(); } });

  const entropyEl = h("span", { class: "hint" });
  function drawEntropy() {
    const size = buildCharset(o).length, bits = estimateEntropyBits(num(o.length, 4, 128, 16), size), s = entropyLabel(bits);
    entropyEl.replaceChildren(...(size > 0
      ? [`~${bits} bits of entropy — `, h("b", { style: `color:${TONE[s.tone]}` }, s.label)]
      : [h("span", { style: "color:var(--err)" }, "Select at least one character type")]));
  }

  function drawOpts() {
    optsEl.replaceChildren(
      h("div", { class: "label" }, "Options"),
      h("div", { class: "line" }, h("span", { class: "k" }, "Length"), number("length", 4, 128), h("span", { class: "k", style: "margin-left:10px" }, "How many"), number("count", 1, 20)),
      check("lower", "Lowercase (a-z)"), check("upper", "Uppercase (A-Z)"), check("numbers", "Numbers (0-9)"), check("symbols", "Symbols (!@#$…)"),
      o.symbols ? h("div", { class: "line" }, h("span", { class: "hint grow", style: "padding-left:24px" }, "Maximum symbols (blank = no limit)"), small(o.maxSymbols, (v) => (o.maxSymbols = v), "any")) : null,
      check("excludeAmbiguous", "Exclude ambiguous characters (0/O, 1/l/I)"),
      h("div", { class: "line", style: "margin-top:8px" }, entropyEl),
      h("div", { class: "hint", style: "margin-top:6px" }, "Uses the browser's cryptographically secure random generator, not Math.random(). Nothing generated here is stored or sent anywhere (only your option choices are remembered)."));
    drawEntropy();
  }

  function drawOut() {
    outEl.replaceChildren(...(error ? [h("div", { class: "err" }, error)] : [
      h("div", { class: "panel" },
        outputBar({ label: `${list.length} generated`, get: () => list.join("\n"), send: false, status, what: `${list.length} password${list.length === 1 ? "" : "s"}`, copyTitle: "Copy all passwords, one per line" }),
        ...list.map((pw) => h("div", { class: "line" }, h("input", { class: "mono val grow", value: pw, readonly: true, spellcheck: "false", onfocus: (e) => e.target.select() }), ...(list.length > 1 ? [copyBtn(pw)] : []))))]));
  }

  const status = createStatus();
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, h("button", { class: "btn", onclick: generate }, "Regenerate"), status.el);
  root.append(optsEl, outEl);
  drawOpts(); generate();
  return root;
}
