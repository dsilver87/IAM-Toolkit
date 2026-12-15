import { h } from "./builder.js";
import { loadItems, updateItem, removeItem } from "./fillitems.js";

const MSG = { invalid: "Give the item a name (up to 60 characters) and some text.", exists: "Another item already has that name.", gone: "That item has changed or been deleted." };

// Name and text boxes for one saved item. onDone(saved) runs after Save (true) or Cancel (false).
export function itemEditor(it, { onDone }) {
  const name = h("input", { class: "grow", style: "width:100%;box-sizing:border-box", "aria-label": "Item name", placeholder: "Name", spellcheck: "false" });
  const text = h("textarea", { rows: 3, style: "width:100%;box-sizing:border-box;margin-top:4px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px", "aria-label": "Item text", spellcheck: "false" });
  name.value = it.name || ""; text.value = it.text || "";
  const err = h("div", { class: "imerr", style: "color:var(--danger-text);font-size:12px", hidden: true });
  const save = async () => { const r = await updateItem(it.name, it.text, name.value, text.value); if (r === "ok") onDone(true); else { err.hidden = false; err.textContent = MSG[r]; } };
  [name, text].forEach((e) => e.addEventListener("input", () => { err.hidden = true; }));
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } else if (e.key === "Escape") { e.stopPropagation(); onDone(false); } });
  text.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); onDone(false); } });
  return h("div", { class: "itemedit", style: "padding:4px 6px" }, name, text, err,
    h("div", { class: "line", style: "margin:6px 0 0" }, h("button", { type: "button", class: "btn primary", onclick: save }, "Save"), h("button", { type: "button", class: "btn", onclick: () => onDone(false) }, "Cancel")));
}

// The "My snippets" section for the side panel: each saved fill snippet with Edit, Copy and delete.
export function createItemsList() {
  const list = h("div"), cnt = h("span", { class: "cnt" }), el = h("div", { class: "panel showlabel" }, h("span", { class: "label" }, "My snippets", cnt), list); let editing = null;
  async function refresh() {
    const items = await loadItems(); cnt.textContent = items.length ? " " + items.length : "";
    list.replaceChildren(...(items.length ? items.map((it) => {
      const key = (it.name || "") + "\u0000" + it.text;
      if (editing === key) return h("div", { class: "saved item" }, itemEditor(it, { onDone: () => { editing = null; refresh(); } }));
      return h("div", { class: "saved item" }, h("div", { class: "ihead" }, h("span", { class: "sname" }, it.name || it.text),
        h("button", { class: "btn", title: "Edit the name and text", onclick: () => { editing = key; refresh(); } }, "Edit"),
        h("button", { class: "btn", onclick: (e) => { navigator.clipboard.writeText(it.text); e.target.textContent = "Copied"; setTimeout(() => (e.target.textContent = "Copy"), 900); } }, "Copy"),
        h("button", { class: "btn ic", title: "Delete", "aria-label": `Delete ${it.name}`, onclick: async () => { await removeItem(it.name, it.text); refresh(); } }, "✕")),
        h("code", { class: "clamp" }, it.text));
    }) : [h("div", { class: "hint" }, "None yet. In a fill box, open Insert and choose Save this box as a snippet.")]));
  }
  try { chrome.storage.onChanged.addListener((c) => { if (c.savedRules && el.isConnected) refresh(); }); } catch {}
  refresh(); return { el };
}
