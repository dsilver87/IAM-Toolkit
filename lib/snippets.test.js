import { describe, it, expect } from "vitest";
import { SAVIYNT_SNIPPETS, ENTRA_USER_SNIPPETS, ENTRA_DEVICE_SNIPPETS, GRAPH_SNIPPETS, CSV_SNIPPETS } from "./snippets.js";
import { SAVIYNT_ATTRIBUTES, operatorsForSaviyntAttr, newRuleRow, buildCondition } from "./saviyntRule.js";
import { ENTRA_ATTRIBUTES, DEVICE_ATTRIBUTES, operatorsForEntraAttr, newEntraRow, buildEntraCondition } from "./entraRule.js";
import { GRAPH_BATCH_SNIPPETS } from "./snippets.js";
import { buildBatchPayload, newBatchRow, GRAPH_BATCH_URLS } from "./graph.js";
import { GRAPH_FILTER_OPERATORS, newGraphFilterRow, buildGraphCondition } from "./graph.js";
import { BASE_ATTRIBUTES } from "./saviyntRule.js";

describe("built-in snippets", () => {
  it("Saviynt snippets use real attributes and operators and build", () => {
    for (const s of SAVIYNT_SNIPPETS) for (const r of s.rows) {
      expect(SAVIYNT_ATTRIBUTES).toContain(r.attr);
      expect(operatorsForSaviyntAttr(r.attr).map((o) => o.id)).toContain(r.op);
      expect(buildCondition(newRuleRow(r))).toBeTruthy();
      if (r.value && r.op !== "isupdated") expect(buildCondition(newRuleRow(r))).toContain(String(r.value).split(",")[0]);
    }
  });
  it("Entra snippets use real attributes and operators and build", () => {
    for (const [list, attrs, obj] of [[ENTRA_USER_SNIPPETS, ENTRA_ATTRIBUTES, "user"], [ENTRA_DEVICE_SNIPPETS, DEVICE_ATTRIBUTES, "device"]])
      for (const s of list) for (const r of s.rows) {
        expect(attrs).toContain(r.attr);
        expect(operatorsForEntraAttr(r.attr).map((o) => o.id)).toContain(r.op);
        expect(buildEntraCondition(newEntraRow(r), obj)).toBeTruthy();
        if (r.value) expect(buildEntraCondition(newEntraRow(r), obj)).toContain(r.value);
      }
  });
  it("Graph snippets use known operators and build", () => {
    for (const s of GRAPH_SNIPPETS) for (const r of s.rows) {
      expect(GRAPH_FILTER_OPERATORS.map((o) => o.id)).toContain(r.op);
      expect(buildGraphCondition(newGraphFilterRow(r))).toBeTruthy();
      expect(buildGraphCondition(newGraphFilterRow(r))).toContain(r.value);
    }
  });
  it("CSV column sets only use known base or custom columns", () => {
    for (const s of CSV_SNIPPETS) for (const c of s.text.split(",")) expect(SAVIYNT_ATTRIBUTES.map((x) => x.toLowerCase())).toContain(c.toLowerCase());
  });
  it("Graph batch examples build valid payloads", () => {
    for (const s of GRAPH_BATCH_SNIPPETS) {
      const p = buildBatchPayload(s.rows.map((r) => newBatchRow(r)));
      expect(p.errs).toEqual({});
      expect(p.count).toBe(s.rows.length);
      for (const r of JSON.parse(p.json).requests) expect(r.url.startsWith("/")).toBe(true);
    }
  });
});

describe("batch payload", () => {
  it("leaves out blank-URL requests and renumbers ids and dependsOn", () => {
    const rows = [newBatchRow({ url: "" }), newBatchRow({ url: "/users/1" }), newBatchRow({ url: "/users/2", dependsOn: "2" }), newBatchRow({ url: "/x", dependsOn: "1" })];
    const j = JSON.parse(buildBatchPayload(rows).json).requests;
    expect(j.map((r) => r.id)).toEqual(["1", "2", "3"]);
    expect(j[1].dependsOn).toEqual(["1"]);
    expect(j[2].dependsOn).toBeUndefined();
  });
  it("reports a body that is not JSON", () => {
    const r = newBatchRow({ method: "PATCH", url: "/users/1", body: "{nope" });
    expect(Object.keys(buildBatchPayload([r]).errs)).toEqual([String(r.id)]);
  });
  it("suggestions are all relative paths", () => { for (const u of GRAPH_BATCH_URLS) expect(u.startsWith("/")).toBe(true); });
});
