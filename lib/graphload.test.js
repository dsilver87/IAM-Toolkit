import { describe, it, expect } from "vitest";
import { parseGraphUrl, parseGraphFilter, parseGraphBatch, buildGraphCondition } from "./graph.js";
import { assembleWithGroups } from "./ruleAssembly.js";

const rt = (f) => { const r = parseGraphFilter(f); return r.ok ? assembleWithGroups(r.rows, buildGraphCondition) : null; };

describe("graph load", () => {
  it("round-trips filters (builder output parses back to the same output)", () => {
    for (const f of ["department eq 'Sales'", "accountEnabled eq true and department eq 'IT'", "startsWith(displayName,'A') or userType ne 'Guest'", "id in ('a','b')", "employeeId ge 100"]) {
      const once = rt(f); expect(once).toBeTruthy(); expect(rt(once)).toBe(once);
      expect(parseGraphFilter(f).rows.map((r) => r.attr)).toEqual(parseGraphFilter(once).rows.map((r) => r.attr));
    }
  });
  it("handles grouping", () => {
    const r = parseGraphFilter("((a eq 'x') or (b eq 'y')) and (startsWith(c,'z'))");
    expect(r.ok).toBe(true);
    expect(r.rows.map((x) => [x.groupOpen, x.groupClose, x.joiner])).toEqual([[1, 0, "and"], [0, 1, "or"], [0, 0, "and"]]);
    const once = rt("((a eq 'x') or (b eq 'y')) and (startsWith(c,'z'))"); expect(once).toBe("((a eq 'x') or (b eq 'y')) and (startsWith(c,'z'))"); expect(rt(once)).toBe(once);
  });
  it("keeps 'and' inside quoted values", () => {
    expect(parseGraphFilter("displayName eq 'Tom and Jerry'").rows[0].value).toBe("Tom and Jerry");
  });
  it("reports unparseable filters", () => { expect(parseGraphFilter("not (a eq 'x')").ok).toBe(false); });
  it("parses a full URL, readable or encoded", () => {
    const r = parseGraphUrl("https://graph.microsoft.com/beta/users?$select=id,displayName&$filter=department eq 'Sales'&$orderby=displayName desc&$top=5&$count=true");
    expect(r).toMatchObject({ apiVersion: "beta", endpointId: "users", select: ["id", "displayName"], orderBy: "displayName", orderDir: "desc", top: "5", count: true });
    expect(r.rows[0]).toMatchObject({ attr: "department", value: "Sales" });
    const e = parseGraphUrl("https://graph.microsoft.com/v1.0/groups?$filter=" + encodeURIComponent("mailEnabled eq true") + "&$search=" + encodeURIComponent('"displayName:Doe"'));
    expect(e.endpointId).toBe("groups"); expect(e.rows[0].valueType).toBe("bool"); expect(e.search).toBe('"displayName:Doe"');
  });
  it("uses custom path for unknown endpoints and rejects other URLs", () => {
    expect(parseGraphUrl("https://graph.microsoft.com/v1.0/me/messages")).toMatchObject({ endpointId: "custom", customPath: "/me/messages" });
    expect(parseGraphUrl("https://example.com/x").error).toBeTruthy();
  });
  it("loads batches", () => {
    const r = parseGraphBatch(JSON.stringify({ requests: [{ id: "1", method: "GET", url: "/me" }, { id: "2", method: "PATCH", url: "/me", body: { a: 1 }, headers: {}, dependsOn: ["1"] }] }));
    expect(r.rows).toHaveLength(2);
    expect(r.rows[1]).toMatchObject({ method: "PATCH", dependsOn: "1" });
    expect(JSON.parse(r.rows[1].body)).toEqual({ a: 1 });
    expect(parseGraphBatch("nope").error).toBeTruthy();
  });
});
