// Undo / redo buttons + Ctrl+Z / Ctrl+Y for a builder. get() returns the rows, set(rows) replaces them, redraw() repaints.
import { h } from "./builder.js";
import { createHistory } from "./lib/history.js";
export function undoBar({ get, set, redraw }) {
  const hist = createHistory(), clone = (r) => structuredClone(r);
  const undoBtn = h("button", { class: "btn ic", title: "Undo (Ctrl+Z)", "aria-label": "Undo", onclick: () => undo() }, "↶");
  const redoBtn = h("button", { class: "btn ic", title: "Redo (Ctrl+Y)", "aria-label": "Redo", onclick: () => redo() }, "↷");
  const refresh = () => { undoBtn.disabled = !hist.canUndo(); redoBtn.disabled = !hist.canRedo(); };
  const apply = (s) => { if (!s) return; set(s); redraw(); refresh(); };
  const undo = () => apply(hist.undo(clone(get()))), redo = () => apply(hist.redo(clone(get())));
  refresh();
  return {
    el: h("span", { class: "line", style: "gap:2px;margin:0" }, undoBtn, redoBtn),
    snap(key = null) { hist.push(clone(get()), key); refresh(); },     // call BEFORE changing the rows
    clear() { hist.clear(); refresh(); }, refresh,
    keys(container) {
      container.addEventListener("keydown", (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const t = e.target, editable = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) && !["checkbox", "button"].includes(t.type));
        if (editable) return;                                                   // inside a text field the browser's own undo applies
        const k = e.key.toLowerCase();
        if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
      });
    },
  };
}
