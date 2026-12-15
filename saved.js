import { h } from "./builder.js";
const KEY = "savedRules";
const load = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch { return []; } };
const store = async (l) => { try { await chrome.storage.local.set({ [KEY]: l }); } catch {} };

// Saved-items panel for a given kind. Returns { el, save(text) } — Copy and delete only.
export function createSavedList(kind, title = "Saved", onLoad = null, opts = {}) {
  const match = opts.match || (() => true);
  const list = h("div"), subs = new Set(), open = new Set(); let drag = -1;
  const cnt = h("span", { class: "cnt" }), el = h("div", { class: "panel" + (opts.section ? " showlabel" : "") }, h("span", { class: "label" }, title, cnt), list);
  async function refresh() {
    const all = await load();
    subs.forEach((fn) => fn(all.filter((s) => s.kind === kind).map((s) => ({ text: s.text, name: s.name || "" }))));
    const mine = all.map((s, i) => ({ ...s, i })).filter((s) => s.kind === kind && match(s.text));
    cnt.textContent = mine.length ? " " + mine.length : ""; if (opts.section) el.hidden = !mine.length;
    list.replaceChildren(...mine.map((s, pos) => {
      const key = (s.name || "") + "\u0000" + s.text, isOpen = open.has(key);
      const row = h("div", { class: "saved" + (isOpen ? " open" : "") },
        h("div", { class: "ihead" },
          h("span", { class: "grip", title: "Drag to reorder", draggable: "true",
            ondragstart: (e) => { drag = pos; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(pos)); row.classList.add("dragging"); },
            ondragend: () => { drag = -1; row.classList.remove("dragging"); list.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter")); } }, "⠿"),
          h("button", { class: "stoggle", title: isOpen ? "Hide the text" : "Show the text", "aria-expanded": String(isOpen),
            onclick: () => { isOpen ? open.delete(key) : open.add(key); refresh(); } },
            h("span", { class: "car" }, isOpen ? "▾" : "▸"), h("span", { class: s.name ? "sname" : "sname plain" }, s.name || s.text.split("\n")[0])),
          onLoad ? h("button", { class: "btn", title: "Load into the builder", onclick: () => onLoad(s.text) }, "Load") : null,
          h("button", { class: "btn", onclick: (e) => { navigator.clipboard.writeText(s.text); e.target.textContent = "Copied"; setTimeout(() => (e.target.textContent = "Copy"), 900); } }, "Copy"),
          h("button", { class: "btn ic", title: "Delete", onclick: async () => { const l = await load(); l.splice(s.i, 1); await store(l); refresh(); } }, "✕")),
        isOpen ? h("code", {}, s.text) : null);
      row.addEventListener("dragover", (e) => {
        if (drag < 0) return; e.preventDefault();
        const r = row.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2;
        list.querySelectorAll(".dropbefore,.dropafter").forEach((n) => n.classList.remove("dropbefore", "dropafter"));
        row.classList.add(before ? "dropbefore" : "dropafter");
      });
      row.addEventListener("drop", async (e) => {
        if (drag < 0) return; e.preventDefault();
        const r = row.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2;
        let to = before ? pos : pos + 1; const from = drag; drag = -1;
        if (from < to) to--;
        if (from === to) { refresh(); return; }
        const l = await load(), idx = l.map((x, i) => (x.kind === kind && match(x.text) ? i : -1)).filter((i) => i >= 0);
        const items = idx.map((i) => l[i]); const [m] = items.splice(from, 1); items.splice(to, 0, m);
        idx.forEach((i, k) => { l[i] = items[k]; }); await store(l); refresh();
      });
      return row;
    }));
  }
  try { chrome.storage.onChanged.addListener((c) => { if (c.savedRules && el.isConnected) refresh(); }); } catch {}
  refresh();
  return { el, onChange: (fn) => { subs.add(fn); }, async save(text, name = "") { if (!text) return; const l = await load(); l.push(name.trim() ? { kind, text, name: name.trim() } : { kind, text }); await store(l); refresh(); } };
}
