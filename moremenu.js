// A small "⋯" button with a menu of the less used actions. items: [label, disabled, fn] or null for a divider.
import { h } from "./builder.js";

export function moreMenu(items, { label = "⋯", title = "More actions", left = false } = {}) {
  const menu = h("div", { class: "menu emenu", role: "menu", hidden: true, style: left ? "left:0;right:auto" : "left:auto;right:0" });
  const btn = h("button", { type: "button", class: "btn", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": label === "⋯" ? title : label, title }, label);
  const wrap = h("span", { class: "mwrap" }, btn, menu);
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", away, true); };
  const away = (e) => { if (!wrap.contains(e.target)) close(); };
  btn.onclick = () => { if (!menu.hidden) { close(); return; } menu.hidden = false; btn.setAttribute("aria-expanded", "true"); document.addEventListener("click", away, true); menu.querySelector("button:not([disabled])")?.focus(); };
  wrap.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) { e.stopPropagation(); close(); btn.focus(); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !menu.hidden) { const bs = [...menu.querySelectorAll("button:not([disabled])")], i = bs.indexOf(document.activeElement); bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus(); e.preventDefault(); }
  });
  for (const it of items) { if (!it) { menu.append(h("div", { class: "sep" })); continue; } const [l, off, fn] = it; menu.append(h("button", { type: "button", role: "menuitem", disabled: off, onclick: () => { close(); btn.focus(); fn(); } }, h("span", {}, l))); }
  return wrap;
}
