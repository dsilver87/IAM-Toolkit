import { describe, it, expect } from "vitest";
import { dropIndex, moveIndex, remapDepends, clampIndex, reorderBy } from "./reorder.js";
describe("reorder", () => {
  it("dropIndex accounts for the removed item", () => {
    expect(dropIndex(0, 2, false)).toBe(1); expect(dropIndex(0, 2, true)).toBe(2);   // A B C D: drag A before C -> B A C D
    expect(dropIndex(3, 1, false)).toBe(1); expect(dropIndex(3, 1, true)).toBe(2);
    expect(dropIndex(1, 1, false)).toBe(1); expect(dropIndex(1, 1, true)).toBe(1);   // onto itself: no change
    expect(dropIndex(0, 3, true)).toBe(3);
  });
  it("moveIndex", () => {
    const l = ["a", "b", "c", "d"];
    expect(moveIndex(l, 0, dropIndex(0, 2, false))).toEqual(["b", "a", "c", "d"]);
    expect(moveIndex(l, 3, 0)).toEqual(["d", "a", "b", "c"]); expect(moveIndex(l, 1, 99)).toEqual(["a", "c", "d", "b"]);
    expect(moveIndex(l, 9, 0)).toEqual(l); expect(l).toEqual(["a", "b", "c", "d"]); expect(clampIndex(l, -4)).toBe(0);
  });
  it("remapDepends follows the request when rows move", () => {
    const a = { n: "a", dependsOn: "" }, b = { n: "b", dependsOn: "1" }, c = { n: "c", dependsOn: "2" };   // b after a, c after b
    const before = [a, b, c], after = moveIndex(before, 0, 2);                                             // b c a
    remapDepends(before, after);
    expect(after.map((r) => r.n)).toEqual(["b", "c", "a"]); expect(b.dependsOn).toBe("3"); expect(c.dependsOn).toBe("1");
  });
  it("remapDepends clears a dependency on a deleted request and tracks inserts", () => {
    const a = { dependsOn: "" }, b = { dependsOn: "1" }, c = { dependsOn: "1" };
    const after = [b, c]; remapDepends([a, b, c], after); expect(b.dependsOn).toBe(""); expect(c.dependsOn).toBe("");
    const x = { dependsOn: "" }, y = { dependsOn: "1" }, n = { dependsOn: "" };
    const ins = [x, n, y]; remapDepends([x, y], ins); expect(y.dependsOn).toBe("1");
  });
});

const row = (attr, joiner, o = 0, c = 0) => ({ id: attr, attr, joiner, groupOpen: o, groupClose: c });
const names = (l) => l.map((r) => r.attr).join(",");
const shape = (l) => l.map((r) => `${"(".repeat(r.groupOpen)}${r.attr}${")".repeat(r.groupClose)}`).join(" ");
describe("reorderBy joiners", () => {
  const mk = () => [row("a", "AND", 1), row("b", "OR"), row("c", "OR", 0, 1), row("d", "AND", 1, 1), row("e", "AND")];
  const js = (l) => l.map((r) => r.joiner).join(",");
  it("a row dragged out of an OR group to the end takes the AND used between top-level items", () => {
    const l = [row("a", "AND", 1), row("b", "OR"), row("c", "OR", 0, 1), row("d", "AND", 1, 1)];
    const out = reorderBy(l, 2, 3, true); expect(shape(out)).toBe("(a b) (d) c"); expect(out[3].joiner).toBe("AND");
  });
  it("inside a group it takes that group's OR", () => {
    const out = reorderBy(mk(), 0, 1, true); expect(shape(out)).toBe("(b a c) (d) e"); expect(out[1].joiner).toBe("OR");
  });
  it("a row entering a group takes the group's connector", () => {
    const out = reorderBy(mk(), 4, 1, false); expect(shape(out)).toBe("(a e b c) (d)"); expect(out[1].joiner).toBe("OR");
  });
  it("moving to the very start: the old first row gets the moved row's joiner", () => {
    const l = [row("a", "AND"), row("b", "OR"), row("c", "AND")];
    const out = reorderBy(l, 2, 0, false); expect(js(out)).toBe("AND,AND,OR");
  });
});
describe("reorderBy with groups", () => {
  // ( a OR b OR c ) AND ( d ) AND e
  const base = () => [row("a", "AND", 1), row("b", "OR"), row("c", "OR", 0, 1), row("d", "AND", 1, 1), row("e", "AND")];
  it("dragging a group member to the bottom puts it outside and leaves the other rows where they were", () => {
    const out = reorderBy(base(), 1, 4, true);                       // b after e
    expect(shape(out)).toBe("(a c) (d) e b");
  });
  it("moving the first row of a group down inside it keeps the group around the same rows", () => {
    expect(shape(reorderBy(base(), 0, 1, true))).toBe("(b a c) (d) e");
  });
  it("moving the last row of a group down past the group leaves it, shrinking the group", () => {
    expect(shape(reorderBy(base(), 2, 3, true))).toBe("(a b) (d) c e");     // after d's own group: outside
  });
  it("a row outside enters a group by landing between its rows", () => {
    expect(shape(reorderBy(base(), 4, 1, false))).toBe("(a e b c) (d)");
  });
  it("a group that wraps only the moved row moves with it", () => {
    expect(shape(reorderBy(base(), 3, 0, false))).toBe("(d) (a b c) e");
  });
  it("a group left with no rows disappears", () => {
    const l = [row("x", "AND", 1, 1), row("y", "AND")];
    expect(shape(reorderBy(l, 0, 1, true))).toBe("y (x)");
    const l2 = [row("p", "AND"), row("x", "AND", 1), row("y", "OR", 0, 1)]; expect(shape(reorderBy(l2, 1, 0, false))).toBe("x p (y)");
  });
  it("a joiner placeholder on the first row is replaced when it moves down", () => {
    const l = [row("a", "AND"), row("b", "OR"), row("c", "AND")];
    const out = reorderBy(l, 0, 2, true); expect(names(out)).toBe("b,c,a"); expect(out[2].joiner).toBe("AND");
    const up = reorderBy(l, 2, 0, false); expect(names(up)).toBe("c,a,b"); expect(up[1].joiner).toBe("AND");
  });
  it("no-op moves and unbalanced rules", () => {
    expect(names(reorderBy(base(), 1, 0, true))).toBe("a,b,c,d,e");
    expect(names(reorderBy([row("a", "AND", 1), row("b", "AND")], 0, 1, true))).toBe("b,a");   // unbalanced: plain move
  });
  it("lists without brackets just move", () => {
    const a = { n: 1 }, b = { n: 2 }, c = { n: 3 }, out = reorderBy([a, b, c], 0, 2, true);
    expect(out).toEqual([b, c, a]); expect(out[2]).toBe(a);
  });
});

import { moveUnit, stepUnit, fixBrackets, rowsToTree, treeToRows } from "./groups.js";
const R = (attr, joiner, o = 0, c = 0) => row(attr, joiner, o, c);
describe("tree round trip", () => {
  it("flattening the tree gives the same rows back", () => {
    const l = [R("a", "AND", 2), R("b", "OR", 0, 1), R("c", "AND", 1, 1), R("d", "AND", 0, 1), R("e", "OR")];
    expect(treeToRows(rowsToTree(l)).map((r) => [r.id, r.joiner, r.groupOpen, r.groupClose])).toEqual(l.map((r) => [r.id, r.joiner, r.groupOpen, r.groupClose]));
  });
});
describe("moveUnit: into groups and whole groups", () => {
  const base = () => [R("a", "AND", 1), R("b", "OR"), R("c", "OR", 0, 1), R("d", "AND", 1, 1), R("e", "AND")];   // (a b c) (d) e
  it("drop into a group at its start or end", () => {
    expect(shape(moveUnit(base(), { row: "e" }, { into: 0, end: false }))).toBe("(e a b c) (d)");
    expect(shape(moveUnit(base(), { row: "e" }, { into: 0, end: true }))).toBe("(a b c e) (d)");
    const out = moveUnit(base(), { row: "e" }, { into: 0, end: true }); expect(out[3].joiner).toBe("OR");
  });
  it("a row already in the group can go to its start or end", () => {
    expect(shape(moveUnit(base(), { row: "b" }, { into: 0, end: true }))).toBe("(a c b) (d) e");
    expect(shape(moveUnit(base(), { row: "c" }, { into: 0, end: false }))).toBe("(c a b) (d) e");
    expect(shape(moveUnit(base(), { row: "a" }, { into: 0, end: false }))).toBe("(a b c) (d) e");
  });
  it("a whole group moves as a block", () => {
    const out = moveUnit(base(), { group: 0 }, { anchor: { row: "e" }, after: true, climb: true });
    expect(shape(out)).toBe("(d) e (a b c)"); expect(out[2].joiner).toBe("AND");
    expect(shape(moveUnit(base(), { group: 1 }, { anchor: { group: 0 }, after: false, climb: false }))).toBe("(d) (a b c) e");
  });
  it("a group can't be dropped into itself", () => {
    const l = base(); expect(moveUnit(l, { group: 0 }, { into: 0, end: true })).toBe(l);
    expect(moveUnit(l, { group: 0 }, { anchor: { row: "b" }, after: true, climb: true })).toBe(l);
  });
  it("nested groups travel with their parent", () => {
    const l = [R("p", "AND"), R("a", "AND", 2), R("b", "OR", 0, 1), R("c", "OR", 0, 1), R("z", "AND")];      // p ((a b) c) z
    expect(shape(moveUnit(l, { group: 0 }, { anchor: { row: "z" }, after: true, climb: true }))).toBe("p z ((a b) c)");
    expect(shape(moveUnit(l, { group: 1 }, { anchor: { row: "p" }, after: false, climb: true }))).toBe("(a b) p (c) z");
  });
});
describe("stepUnit: one boundary per press", () => {
  const base = () => [R("x", "AND"), R("a", "AND", 1), R("b", "OR"), R("c", "OR", 0, 1), R("d", "AND")];       // x (a b c) d
  it("down enters the next group at its first position, then steps through, then leaves", () => {
    let l = stepUnit(base(), { row: "x" }, 1); expect(shape(l)).toBe("(x a b c) d");
    l = stepUnit(l, { row: "x" }, 1); expect(shape(l)).toBe("(a x b c) d");
    l = stepUnit(l, { row: "x" }, 1); l = stepUnit(l, { row: "x" }, 1); expect(shape(l)).toBe("(a b c x) d");
    l = stepUnit(l, { row: "x" }, 1); expect(shape(l)).toBe("(a b c) x d");
  });
  it("up enters the previous group at its last position, then leaves at the start", () => {
    let l = stepUnit(base(), { row: "d" }, -1); expect(shape(l)).toBe("x (a b c d)");
    l = stepUnit(stepUnit(stepUnit(l, { row: "d" }, -1), { row: "d" }, -1), { row: "d" }, -1); expect(shape(l)).toBe("x (d a b c)");
    l = stepUnit(l, { row: "d" }, -1); expect(shape(l)).toBe("x d (a b c)");
  });
  it("a collapsed group is stepped over, not entered", () => {
    expect(shape(stepUnit(base(), { row: "x" }, 1, new Set([0])))).toBe("(a b c) x d");
  });
  it("can't move past the ends", () => {
    const l = base(); expect(stepUnit(l, { row: "x" }, -1)).toBe(l); expect(stepUnit(l, { row: "d" }, 1)).toBe(l);
  });
  it("a group steps like a row", () => {
    expect(shape(stepUnit(base(), { group: 0 }, 1))).toBe("x d (a b c)");
  });
});
describe("fixBrackets", () => {
  it("closes open groups at the end and drops stray closes", () => {
    expect(shape(fixBrackets([R("a", "AND", 1), R("b", "OR")]))).toBe("(a b)");
    expect(shape(fixBrackets([R("a", "AND", 0, 1), R("b", "OR", 1), R("c", "AND", 0, 2)]))).toBe("a (b c)");
    expect(shape(fixBrackets([R("a", "AND", 2), R("b", "OR", 0, 1), R("c", "OR")]))).toBe("((a b) c)");
  });
});
