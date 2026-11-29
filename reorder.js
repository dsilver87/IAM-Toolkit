// DOM side of reordering: drag handle + drop targets, Alt+Up/Down keys, and focus restore after a redraw.
import { h } from "./builder.js";
import { dropIndex } from "./lib/reorder.js";

let drag = null;
const clear = () => document.querySelectorAll(".drop-before,.drop-after,.dragging").forEach((n) => n.classList.remove("drop-before", "drop-after", "dragging"));

// Make `card` a drop target and return a drag handle for it.
//   scope: only handles and cards with the same scope interact (e.g. "saviynt", "batch")
//   getIndex(): the card's current index; onMove(from, to): apply the move; axis: "y" for stacked rows, "x" for chips
export function sortable(card, { scope, getIndex, onMove, axis = "y", handleClass = "dh", title = "Drag to reorder" }) {
  card.addEventListener("dragover", (e) => {
    if (!drag || drag.scope !== scope) return;
    e.preventDefault(); e.dataTransfer.dropEffect = "move";
    const r = card.getBoundingClientRect(), after = axis === "y" ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
    card.classList.toggle("drop-after", after); card.classList.toggle("drop-before", !after);
  });
  card.addEventListener("dragleave", (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove("drop-before", "drop-after"); });
  card.addEventListener("drop", (e) => {
    if (!drag || drag.scope !== scope) return;
    e.preventDefault();
    const after = card.classList.contains("drop-after"), from = drag.from, to = dropIndex(from, getIndex(), after);
    const over = getIndex(); clear(); drag = null; if (to !== from) onMove(from, to, { over, after });
  });
  return h("span", { class: handleClass, draggable: "true", title, "aria-hidden": "true",
    ondragstart: (e) => { drag = { scope, from: getIndex() }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "reorder");
      try { e.dataTransfer.setDragImage(card, 12, 12); } catch {} setTimeout(() => card.classList.add("dragging"), 0); },
    ondragend: () => { drag = null; clear(); } }, "⠿");
}

// Alt+ArrowUp / Alt+ArrowDown on any control inside a row ([data-rid]) moves that row. Not inside <select> (Alt+Down opens it).
export function altArrowMove(container, onMove, axisKeys = ["ArrowUp", "ArrowDown"]) {
  container.addEventListener("keydown", (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || !axisKeys.includes(e.key) || e.target.tagName === "SELECT") return;
    const card = e.target.closest("[data-rid]"); if (!card || !container.contains(card)) return;
    e.preventDefault(); onMove(card.dataset.rid, e.key === axisKeys[0] ? -1 : 1, null);
  });
}

// After a redraw put focus back: on the same action button (if still enabled, else its twin), or on the row's first text field.
export function focusRow(root, rid, act) {
  const card = root && root.querySelector(`[data-rid="${String(rid).replace(/"/g, '\\"')}"]`); if (!card) return;
  const twin = { up: "down", down: "up", left: "right", right: "left" };
  const scope = card.classList.contains("grp") ? card.querySelector(":scope > .grp-h") : card;      // a group's own buttons, not its rows'
  const el = (act && (scope.querySelector(`[data-act="${act}"]:not([disabled])`) || scope.querySelector(`[data-act="${twin[act]}"]:not([disabled])`)))
    || card.querySelector("input.mono, input:not([type=checkbox])") || card;
  el.focus({ preventScroll: false });
}

// ---- Group-aware drag and drop (rule builders) ----
// A source is a row ({ row: id }) or a whole group ({ group: gi }); a target is the edge of a row / collapsed group (before or after) or the
// inside of a group (its header = first position, its bottom strip = last). The caller decides what a drop means.
let gdrag = null;
const gclear = () => { document.body.classList.remove("dragging-row"); document.querySelectorAll(".drop-before,.drop-after,.drop-into,.dragging").forEach((n) => n.classList.remove("drop-before", "drop-after", "drop-into", "dragging")); };

export function groupHandle(el, { scope, src, image, title = "Drag to reorder", cls = "dh" }) {
  return h("span", { class: cls, draggable: "true", title, "aria-hidden": "true",
    ondragstart: (e) => { e.stopPropagation(); gdrag = { scope, src }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "reorder");
      try { e.dataTransfer.setDragImage(image || el, 12, 12); } catch {} setTimeout(() => { (image || el).classList.add("dragging"); document.body.classList.add("dragging-row"); }, 0); },
    ondragend: () => { gdrag = null; gclear(); } }, "⠿");
}
// mode "edge": onDrop(src, { after }) by which half of the element the pointer is over; mode "into": onDrop(src).
export function dropZone(el, { scope, mode = "edge", onDrop }) {
  el.addEventListener("dragover", (e) => {
    if (!gdrag || gdrag.scope !== scope) return;
    e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "move";
    document.querySelectorAll(".drop-before,.drop-after,.drop-into").forEach((n) => n !== el && n.classList.remove("drop-before", "drop-after", "drop-into"));
    if (mode === "into") { el.classList.add("drop-into"); return; }
    const r = el.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    el.classList.toggle("drop-after", after); el.classList.toggle("drop-before", !after);
  });
  el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("drop-before", "drop-after", "drop-into"); });
  el.addEventListener("drop", (e) => {
    if (!gdrag || gdrag.scope !== scope) return;
    e.preventDefault(); e.stopPropagation();
    const src = gdrag.src, after = el.classList.contains("drop-after"); gdrag = null; gclear();
    onDrop(src, { after });
  });
}
