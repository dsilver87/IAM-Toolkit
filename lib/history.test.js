import { describe, it, expect } from "vitest";
import { createHistory } from "./history.js";
describe("history", () => {
  it("undo and redo walk back and forward", () => {
    const h = createHistory(); h.push("A"); h.push("B");           // states: A -> B -> current C
    expect(h.undo("C")).toBe("B"); expect(h.undo("B")).toBe("A"); expect(h.undo("A")).toBe(null);
    expect(h.redo("A")).toBe("B"); expect(h.redo("B")).toBe("C"); expect(h.canRedo()).toBe(false);
  });
  it("a new change clears redo", () => { const h = createHistory(); h.push("A"); h.undo("B"); expect(h.canRedo()).toBe(true); h.push("X"); expect(h.canRedo()).toBe(false); });
  it("typing in one field is one step; a different field or a pause is a new step", () => {
    const h = createHistory(); h.push("s0", "row1", 0); h.push("s1", "row1", 500); h.push("s2", "row1", 1000);
    expect(h.undo("now")).toBe("s0"); expect(h.canUndo()).toBe(false);
    const g = createHistory(); g.push("a", "r1", 0); g.push("b", "r2", 100); g.push("c", "r2", 3000); expect(g.undo("z")).toBe("c"); expect(g.undo("c")).toBe("b"); expect(g.undo("b")).toBe("a");
  });
  it("limit", () => { const h = createHistory({ limit: 2 }); h.push(1); h.push(2); h.push(3); expect(h.undo(4)).toBe(3); expect(h.undo(3)).toBe(2); expect(h.undo(2)).toBe(null); });
});
