import { describe, it, expect } from "vitest";
import { groupLayout, canGroup, groupRows, ungroup, removeRow, outputSegments, moveUnit, mixedJoinerRows } from "./groups.js";
import { assembleWithGroups } from "./ruleAssembly.js";

const R = (o = [], c = []) => o.map((open, i) => ({ id: i + 1, groupOpen: open, groupClose: c[i] || 0, joiner: "AND", attr: "a" + (i + 1) }));
const cond = (r) => `${r.attr}=1`;
const ids = (...n) => new Set(n);

describe("groupLayout", () => {
  it("nests groups and records depth", () => {
    const L = groupLayout(R([0, 2, 0, 0], [0, 0, 1, 1])); // x ((y z) w)
    expect(L.balanced).toBe(true);
    expect(L.groups).toEqual([{ start: 1, end: 3, depth: 0 }, { start: 1, end: 2, depth: 1 }]);
    expect(L.perRow[1].opens).toEqual([0, 1]);
    expect(L.perRow[2].closes).toEqual([1]); expect(L.perRow[3].closes).toEqual([0]);
  });
  it("a row that opens and closes is a one-row group", () => {
    expect(groupLayout(R([0, 1, 0], [0, 1, 0])).groups).toEqual([{ start: 1, end: 1, depth: 0 }]);
  });
  it("detects unbalanced brackets", () => {
    const a = groupLayout(R([1, 0], [0, 0])); expect(a.balanced).toBe(false); expect(a.unmatched).toHaveLength(1);
    const b = groupLayout(R([0, 0], [0, 1])); expect(b.balanced).toBe(false); expect([...b.badCloseRows]).toEqual([1]);
  });
});

describe("canGroup / groupRows / ungroup", () => {
  it("needs two or more adjacent rows", () => {
    const rows = R([0, 0, 0, 0]);
    expect(canGroup(rows, ids(1)).ok).toBe(false);
    expect(canGroup(rows, ids(1, 3)).reason).toMatch(/next to each other/);
    expect(canGroup(rows, ids(2, 3)).ok).toBe(true);
  });
  it("groups the ticked rows", () => {
    const g = groupRows(R([0, 0, 0, 0]), ids(2, 3));
    expect(assembleWithGroups(g, cond, () => false)).toBe("a1=1 AND (a2=1 AND a3=1) AND a4=1");
  });
  it("can nest a new group around or inside an existing one", () => {
    const base = groupRows(R([0, 0, 0, 0]), ids(2, 3));
    expect(assembleWithGroups(groupRows(base, ids(1, 2, 3)), cond, () => false)).toBe("(a1=1 AND (a2=1 AND a3=1)) AND a4=1");
    expect(assembleWithGroups(groupRows(base, ids(1, 2, 3, 4)), cond, () => false)).toBe("(a1=1 AND (a2=1 AND a3=1) AND a4=1)");
  });
  it("refuses groups that cross an existing one, or repeat it", () => {
    const base = groupRows(R([0, 0, 0, 0]), ids(2, 3));
    expect(canGroup(base, ids(1, 2)).reason).toMatch(/cross/);
    expect(canGroup(base, ids(3, 4)).reason).toMatch(/cross/);
    expect(canGroup(base, ids(2, 3)).reason).toMatch(/already/);
  });
  it("refuses while brackets are unbalanced", () => { expect(canGroup(R([1, 0, 0]), ids(2, 3)).reason).toMatch(/unbalanced/); });
  it("ungroups exactly one pair", () => {
    const rows = groupRows(groupRows(R([0, 0, 0, 0]), ids(2, 3)), ids(1, 2, 3)); // (a1 (a2 a3)) a4
    expect(assembleWithGroups(ungroup(rows, 1), cond, () => false)).toBe("(a1=1 AND a2=1 AND a3=1) AND a4=1"); // inner removed
    expect(assembleWithGroups(ungroup(rows, 0), cond, () => false)).toBe("a1=1 AND (a2=1 AND a3=1) AND a4=1"); // outer removed
  });
});

describe("removeRow", () => {
  it("keeps brackets balanced when a bracketed row is deleted", () => {
    const rows = groupRows(R([0, 0, 0, 0]), ids(2, 3)); // a1 (a2 a3) a4
    expect(groupLayout(removeRow(rows, 2)).balanced).toBe(true);
    expect(assembleWithGroups(removeRow(rows, 2), cond, () => false)).toBe("a1=1 AND (a3=1) AND a4=1");
    expect(assembleWithGroups(removeRow(rows, 3), cond, () => false)).toBe("a1=1 AND (a2=1) AND a4=1");
  });
  it("drops a one-row group with its row", () => {
    const rows = R([0, 1, 0], [0, 1, 0]);
    const out = removeRow(rows, 2); expect(groupLayout(out).balanced).toBe(true); expect(assembleWithGroups(out, cond, () => false)).toBe("a1=1 AND a3=1");
  });
  it("deleting the first or last row stays balanced", () => {
    const rows = groupRows(R([0, 0, 0]), ids(1, 2)); // (a1 a2) a3
    expect(groupLayout(removeRow(rows, 1)).balanced).toBe(true);
    const r2 = groupRows(R([0, 0, 0]), ids(2, 3)); // a1 (a2 a3)
    expect(groupLayout(removeRow(r2, 3)).balanced).toBe(true);
  });
});

describe("outputSegments", () => {
  it("joins to exactly the assembled rule, with and without per-row wrapping", () => {
    for (const wrap of [() => true, () => false, (r) => r.id % 2 === 0]) {
      for (const rows of [R([0, 0]), groupRows(R([0, 0, 0, 0]), ids(2, 3)), R([1, 0], [0, 0]), R([0, 0], [0, 1]), R([2, 0, 0], [0, 1, 1])]) {
        expect(outputSegments(rows, cond, wrap).map((s) => s.s).join("")).toBe(assembleWithGroups(rows, cond, wrap));
      }
    }
  });
  it("tags brackets with depth and flags unmatched ones", () => {
    const seg = outputSegments(R([2, 0], [0, 2]), cond, () => false).filter((s) => s.t === "open" || s.t === "close");
    expect(seg.map((s) => [s.t, s.depth])).toEqual([["open", 0], ["open", 1], ["close", 1], ["close", 0]]);
    expect(outputSegments(R([1, 0]), cond, () => false).filter((s) => s.t === "open")[0].bad).toBe(true);
    expect(outputSegments(R([0, 0], [0, 1]), cond, () => false).filter((s) => s.t === "close")[0].bad).toBe(true);
  });
});

describe("moving a nested group back out", () => {
  const R = (id, o = 0, c = 0) => ({ id, groupOpen: o, groupClose: c, joiner: "OR" });
  it("drop after the outer group puts it at the outer level", () => {
    const rows = [R("A", 1), R("B", 1), R("C", 0, 2)];
    const out = moveUnit(rows, { group: 1 }, { anchor: { group: 0 }, after: true, climb: false });
    expect(out.map((r) => [r.id, r.groupOpen, r.groupClose])).toEqual([["A", 1, 1], ["B", 1, 0], ["C", 0, 1]]);
  });
});

describe("mixedJoinerRows", () => {
  const J = (...j) => j.map((x, i) => ({ id: i + 1, groupOpen: 0, groupClose: 0, joiner: x }));
  it("flags the odd connector at a level that mixes AND and OR", () => {
    expect([...mixedJoinerRows(J("AND", "OR", "OR", "AND"))]).toEqual([3]);            // AND is the odd one out
    expect([...mixedJoinerRows(J("AND", "OR", "AND"))]).toEqual([1, 2]);              // even split flags both
    expect(mixedJoinerRows(J("AND", "AND", "AND")).size).toBe(0);
  });
  it("brackets separate levels, and a mix inside a group flags only that group", () => {
    const g = J("AND", "OR", "AND", "AND"); g[0].groupOpen = 1; g[1].groupClose = 1; g[2].joiner = "AND";
    expect(mixedJoinerRows(g).size).toBe(0);                       // ( a OR b ) AND c AND d
    const m = J("AND", "OR", "AND", "AND"); m[0].groupOpen = 1; m[2].groupClose = 1;
    expect([...mixedJoinerRows(m)]).toEqual([1, 2]);               // ( a OR b AND c ) AND d
  });
  it("ignores unbalanced rules and tags the segments", () => {
    expect(mixedJoinerRows([{ id: 1, groupOpen: 1, groupClose: 0, joiner: "AND" }]).size).toBe(0);
    const seg = outputSegments(J("AND", "OR", "OR", "AND"), (r) => "x", () => false).filter((s) => s.t === "op");
    expect(seg.map((s) => [s.s, s.bad])).toEqual([["OR", false], ["OR", false], ["AND", true]]);
  });
});
