import { h } from "./builder.js";
import { loadItems, updateItem, removeItem, moveItem, insertSnippet } from "./fillitems.js";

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
  const list = h("div"), cnt = h("span", { class: "cnt" }), el = h("div", { class: "panel showlabel" }, h("span", { class: "label" }, "My snippets", cnt), list); let editing = null, drag = -1; const open = new Set();
  async function refresh() {
    const items = await loadItems(); cnt.textContent = items.length ? " " + items.length : "";
    list.replaceChildren(...(items.length ? items.map((it, pos) => {
      const key = (it.name || "") + "\u0000" + it.text;
      if (editing === key) return h("div", { class: "saved item" }, itemEditor(it, { onDone: () => { editing = null; refresh(); } }));
      const isOpen = open.has(key);
      const rename = (e) => {
        e.stopPropagation(); const btn = e.currentTarget.closest(".stoggle");
        const inp = h("input", { class: "rename", value: it.name || "", "aria-label": "Rename", style: "flex:1;min-width:0" });
        const done = async (ok) => { if (ok && inp.value.trim()) await updateItem(it.name, it.text, inp.value, it.text); refresh(); };
        inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); done(true); } else if (ev.key === "Escape") { ev.stopPropagation(); done(false); } });
        inp.addEventListener("blur", () => done(false)); inp.addEventListener("click", (ev) => ev.stopPropagation());
        btn.replaceWith(inp); inp.focus(); inp.select();
      };
      const row = h("div", { class: "saved item" + (isOpen ? " open" : "") }, h("div", { class: "ihead" },
        h("span", { class: "grip", title: "Drag to reorder", draggable: "true",
          ondragstart: (e) => { drag = pos; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(pos)); row.classList.add("dragging"); },
          ondragend: () => { drag = -1; row.classList.remove("dragging"); list.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter")); } }, "⠿"),
        h("button", { class: "stoggle", title: isOpen ? "Hide the text" : "Show the text", "aria-expanded": String(isOpen), onclick: (e) => { const b = e.currentTarget, nowOpen = !open.has(key); nowOpen ? open.add(key) : open.delete(key); row.classList.toggle("open", nowOpen); b.setAttribute("aria-expanded", String(nowOpen)); b.title = nowOpen ? "Hide the text" : "Show the text"; b.querySelector(".car").textContent = nowOpen ? "▾" : "▸"; const c = row.querySelector(":scope > code"); if (nowOpen && !c) row.append(h("code", {}, it.text)); else if (!nowOpen && c) c.remove(); } },
          h("span", { class: "car" }, isOpen ? "▾" : "▸"), h("span", { class: "sname", title: "Double-click to rename", ondblclick: rename }, it.name || it.text)),
        h("button", { class: "btn", title: "Put it into the fill box you were last in (or copy it)", onclick: (e) => { const b = e.currentTarget, r = insertSnippet(it.text); b.textContent = r; setTimeout(() => (b.textContent = "Insert"), 900); } }, "Insert"),
        h("button", { class: "btn", title: "Edit the name and text", onclick: () => { editing = key; refresh(); } }, "Edit"),
        h("button", { class: "btn", title: "Copy the text", onclick: (e) => { navigator.clipboard.writeText(it.text); const b = e.currentTarget; b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 900); } }, "Copy"),
        h("button", { class: "btn ic", title: "Delete", "aria-label": `Delete ${it.name}`, onclick: async () => { await removeItem(it.name, it.text); refresh(); } }, "✕")),
        isOpen ? h("code", {}, it.text) : null);
      row.addEventListener("dragover", (e) => {
        if (drag < 0) return; e.preventDefault();
        const r = row.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2;
        list.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter"));
        row.classList.add(before ? "dropbefore" : "dropafter");
      });
      row.addEventListener("drop", async (e) => {
        if (drag < 0) return; e.preventDefault();
        const r = row.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2, from = drag; drag = -1;
        let to = before ? pos : pos + 1; if (from < to) to--;
        await moveItem(from, to); refresh();
      });
      return row;
    }) : [h("div", { class: "hint" }, "None yet. In a fill box, open Insert and choose Save this box as a snippet.")]));
  }
  try { chrome.storage.onChanged.addListener((c) => { if (c.savedRules && el.isConnected) refresh(); }); } catch {}
  refresh(); return { el };
}
