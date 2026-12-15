import { h } from "./builder.js";
import { shiftDate, isoLocal } from "./lib/template.js";
import { loadItems, addItem, removeItem } from "./fillitems.js";
import { itemEditor } from "./fillitemsui.js";

const DATES = [["Today", "{today}"], ["Today + 7 days", "{today+7d}"], ["Today + 30 days", "{today+30d}"], ["Today + 60 days", "{today+60d}"], ["Today + 90 days", "{today+90d}"],
  ["Today + 3 months", "{today+3m}"], ["Today + 6 months", "{today+6m}"], ["Today + 1 year", "{today+1y}"]];
const UNIT = { d: "days", m: "months", y: "years" };
const preview = (tok, now) => { const m = /^\{today(?:([+-])(\d+)([dmy]))?\}$/.exec(tok); return isoLocal(m && m[1] ? shiftDate(now, m[1], Number(m[2]), m[3]) : now); };

// An "Insert ▾" button that puts a placeholder or saved snippet into `input` at the cursor.
// columns(): other columns that have a fill value; vars(): typed values in use. Calls nothing back: the input's own "input" event carries the change.
export function insertMenu({ input, columns, vars }) {
  const btn = h("button", { type: "button", class: "btn", "aria-haspopup": "menu", "aria-expanded": "false", title: "Insert a date, another column's value, a typed value or a saved item" }, "Insert ▾");
  let pop = null;
  const close = () => { if (!pop) return; pop.remove(); pop = null; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("mousedown", away, true); document.removeEventListener("keydown", esc, true); };
  const away = (e) => { if (pop && !pop.contains(e.target) && e.target !== btn) close(); };
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); input.focus(); } };
  const insert = (text) => {
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    input.value = input.value.slice(0, a) + text + input.value.slice(b);
    close(); input.focus(); const pos = a + text.length; input.setSelectionRange(pos, pos); input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const item = (label, right, onclick, title) => h("button", { type: "button", class: "imi", role: "menuitem", title: title || "", onclick }, h("span", {}, label), right ? h("span", { class: "r" }, right) : null);
  const head = (t) => h("div", { class: "imh" }, t);

  async function open() {
    close(); const now = new Date(), items = await loadItems();
    const customRow = h("div", { class: "imform", hidden: true });
    const sign = h("select", { "aria-label": "Plus or minus" }, h("option", { value: "+" }, "+"), h("option", { value: "-" }, "−"));
    const num = h("input", { type: "number", min: "0", value: "1", style: "width:64px", "aria-label": "How many" });
    const unit = h("select", { "aria-label": "Unit" }, ...Object.entries(UNIT).map(([k, v]) => h("option", { value: k }, v)));
    const tok = () => `{today${sign.value}${Math.max(0, Math.floor(Number(num.value) || 0))}${unit.value}}`;
    const prev = h("span", { class: "r" });
    const upd = () => { prev.textContent = preview(tok(), now); }; [sign, num, unit].forEach((e) => e.addEventListener("input", upd)); upd();
    customRow.append(sign, num, unit, prev, h("button", { type: "button", class: "btn", onclick: () => insert(tok()) }, "Insert"));
    const newVal = h("div", { class: "imform", hidden: true }), nv = h("input", { placeholder: "name, e.g. reason", style: "width:150px", "aria-label": "Name of the new value" });
    const nvErr = h("div", { class: "imerr", hidden: true });
    const addNv = () => {
      const n = nv.value.trim();
      if (!/^[A-Za-z0-9 _-]{1,30}$/.test(n)) { nvErr.hidden = false; nvErr.textContent = n.length > 30 || /[{}]/.test(n) ? "That's text, not a name. A name is a short word like ticket or reason. To keep a whole message, use Save this box as an item." : "Use letters, numbers, spaces, - or _ (up to 30 characters)."; return; }
      insert(`{${n}}`);
    };
    nv.addEventListener("input", () => { nvErr.hidden = true; });
    nv.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addNv(); } });
    newVal.append(nv, h("button", { type: "button", class: "btn", onclick: addNv }, "Insert"), nvErr);
    const saveRow = h("div", { class: "imform", hidden: true }), sn = h("input", { placeholder: "name this item", style: "width:150px", "aria-label": "Name for the saved item" });
    const snErr = h("div", { class: "imerr", hidden: true });
    const doSave = async () => {
      const n = sn.value.trim();
      if (!n || n.length > 60) { snErr.hidden = false; snErr.textContent = n ? "Item names can be up to 60 characters. The text you save is not limited." : "Give the item a name."; return; }
      if (await addItem(n, input.value)) { close(); input.focus(); }
    };
    sn.addEventListener("input", () => { snErr.hidden = true; });
    sn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSave(); } });
    saveRow.append(sn, h("button", { type: "button", class: "btn", onclick: doSave }, "Save"), snErr);
    const toggle = (row, focusEl) => () => { row.hidden = !row.hidden; if (!row.hidden) focusEl.focus(); };
    const cols = columns(), vs = vars();
    pop = h("div", { class: "imenu", role: "menu" },
      head("Dates"), ...DATES.map(([l, t]) => item(l, preview(t, now), () => insert(t))),
      item("Custom date…", "", toggle(customRow, num)), customRow,
      cols.length ? head("Another column") : null, ...cols.map((c) => item(c, `{${c}}`, () => insert(`{${c}}`))),
      head("Typed value"), ...vs.map((v) => item(v, `{${v}}`, () => insert(`{${v}}`))), item("New value…", "", toggle(newVal, nv)), newVal,
      head("My items"), ...items.map((it) => { const row = h("div", { class: "imi2" },
        h("button", { type: "button", class: "imi", role: "menuitem", title: it.text, onclick: () => insert(it.text) }, h("span", {}, it.name || it.text)),
        h("button", { type: "button", class: "btn ic", title: "Edit this item", "aria-label": `Edit ${it.name}`, onclick: () => { const ed = itemEditor(it, { onDone: (saved) => { if (saved) { close(); input.focus(); } else ed.replaceWith(row); } }); row.replaceWith(ed); ed.querySelector("input").focus(); } }, "✎"),
        h("button", { type: "button", class: "btn ic", title: "Delete this item", "aria-label": `Delete ${it.name}`, onclick: async (e) => { await removeItem(it.name, it.text); e.target.closest(".imi2").remove(); } }, "✕")); return row; }),
      items.length ? null : h("div", { class: "imh2" }, "Nothing saved yet"),
      input.value.trim() ? item("Save this box as an item…", "", toggle(saveRow, sn)) : null, saveRow);
    document.body.append(pop);
    const r = btn.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 320 && r.top > below;
    pop.style.left = `${Math.max(4, Math.min(r.right - 300, window.innerWidth - 308))}px`;
    pop.style.top = up ? "" : `${r.bottom + 2}px`; pop.style.bottom = up ? `${window.innerHeight - r.top + 2}px` : "";
    pop.style.maxHeight = `${Math.max(160, Math.min(440, (up ? r.top : below) - 12))}px`;
    btn.setAttribute("aria-expanded", "true"); document.addEventListener("mousedown", away, true); document.addEventListener("keydown", esc, true);
    pop.querySelector(".imi")?.focus();
  }
  btn.addEventListener("click", () => (pop ? close() : open()));
  return btn;
}
