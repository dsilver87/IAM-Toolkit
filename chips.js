import { h } from "./builder.js";

// An on/off chip: a small pill button that stays lit while the option is on. el.setOn(v) changes it from code.
export function chip(label, on, cb, props = {}) {
  let state = !!on;
  const el = h("button", { type: "button", class: "pill", "aria-pressed": String(state), ...props, onclick: () => { state = !state; paint(); cb(state); } }, label);
  const paint = () => { el.classList.toggle("on", state); el.setAttribute("aria-pressed", String(state)); };
  el.setOn = (v) => { state = !!v; paint(); };
  el.dataset.def = state ? "1" : "0";
  paint();
  return el;
}

// A pick-one toggle: items are [id, label, tooltip?] (label may be text or a node). onpick(id) runs when another one is chosen; el.set(id) changes it from code.
export function segmented(items, value, onpick, label, props = {}) {
  let cur = value;
  const btns = items.map(([id, l, tip]) => h("button", { type: "button", "data-v": String(id), title: tip || null, onclick: () => { if (cur === id) return; cur = id; paint(); onpick(id); } }, l));
  const el = h("div", { class: "segmented", role: "group", "aria-label": label, ...props }, btns);
  const paint = () => btns.forEach((b, i) => { const on = items[i][0] === cur; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  el.set = (v) => { cur = v; paint(); };
  paint();
  return el;
}
