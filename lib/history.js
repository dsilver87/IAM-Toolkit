// Undo / redo for the builders. Holds snapshots of the state *before* each change.
export function createHistory({ limit = 60 } = {}) {
  const undo = [], redo = []; let burstKey = null, burstAt = 0;
  return {
    // Call before a change. `key` + time coalesce a burst of typing in one field into a single undo step.
    push(snapshot, key = null, now = Date.now()) {
      if (key != null && key === burstKey && now - burstAt < 1500) { burstAt = now; return; }
      burstKey = key; burstAt = now; undo.push(snapshot); if (undo.length > limit) undo.shift(); redo.length = 0;
    },
    undo(current) { burstKey = null; if (!undo.length) return null; redo.push(current); return undo.pop(); },
    redo(current) { burstKey = null; if (!redo.length) return null; undo.push(current); return redo.pop(); },
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0,
    clear() { undo.length = 0; redo.length = 0; burstKey = null; },
  };
}
