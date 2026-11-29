import { describe, it, expect } from "vitest";
import { needsConsistencyLevelHeader } from "./graph.js";

describe("needsConsistencyLevelHeader", () => {
  it("is false for a plain query with none of the triggers", () => {
    const rows = [{ op: "eq" }];
    expect(needsConsistencyLevelHeader(rows, false, "")).toBe(false);
  });

  it("is true when a row uses contains()", () => {
    const rows = [{ op: "contains" }];
    expect(needsConsistencyLevelHeader(rows, false, "")).toBe(true);
  });

  it("is true when a row uses endsWith()", () => {
    const rows = [{ op: "endsWith" }];
    expect(needsConsistencyLevelHeader(rows, false, "")).toBe(true);
  });

  it("is true when $count is enabled, regardless of rows", () => {
    expect(needsConsistencyLevelHeader([], true, "")).toBe(true);
  });

  it("is true when $search has a value", () => {
    expect(needsConsistencyLevelHeader([], false, "displayName:Doe")).toBe(true);
  });

  it("is false when $search is only whitespace", () => {
    expect(needsConsistencyLevelHeader([], false, "   ")).toBe(false);
  });

  it("does not fire for startsWith alone (not an advanced-query op)", () => {
    const rows = [{ op: "startsWith" }];
    expect(needsConsistencyLevelHeader(rows, false, "")).toBe(false);
  });
});
