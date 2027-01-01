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
