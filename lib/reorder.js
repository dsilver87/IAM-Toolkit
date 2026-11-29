import { moveRowRelative } from "./groups.js";
// Pure helpers for reordering lists (used by drag and drop, ↑/↓ buttons and Alt+arrow keys).
export const clampIndex = (list, i) => Math.max(0, Math.min(list.length - 1, i));
// Where does an item dragged from `from` end up when dropped before/after the item at `over`? (index in the list once it has been removed)
export function dropIndex(from, over, after) { let t = over + (after ? 1 : 0); if (from < t) t--; return t; }
// New array with the item at `from` moved to index `to`. Same array contents otherwise.
export function moveIndex(list, from, to) {
  if (from < 0 || from >= list.length) return list.slice();
  const out = list.slice(), [it] = out.splice(from, 1); out.splice(clampIndex(list, to), 0, it); return out;
}
// Graph batch "dependsOn" holds a request's position ("2" = after request #2). After rows move, are inserted or deleted,
// re-point each dependency at the same request it referred to before; a dependency on a deleted request is cleared.
export function remapDepends(before, after) {
  for (const r of after) {
    if (!r.dependsOn) continue;
    const target = before[Number(r.dependsOn) - 1], k = target ? after.indexOf(target) : -1;
    r.dependsOn = k >= 0 ? String(k + 1) : "";
  }
  return after;
}

// Move the item at `from` next to the item at `over` (before it, or after it when `after`). Lists with brackets (rule conditions) go through
// moveRowRelative so groups behave sensibly; everything else is a plain move that keeps the same objects (batch requests, CSV columns).
export function reorderBy(list, from, over, after) {
  if (from === over || from < 0 || over < 0 || from >= list.length || over >= list.length) return list.slice();
  if (list.some((r) => r && typeof r === "object" && "groupOpen" in r)) {
    const out = moveRowRelative(list, list[from].id, list[over].id, after);
    if (out) return out === list ? list.slice() : out;
  }
  return moveIndex(list, from, dropIndex(from, over, after));
}
