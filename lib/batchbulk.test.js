import { describe, it, expect } from "vitest";
import { parseIdList, encodeBatchId, expandBatchTemplate, splitBatches, buildBatchPayload, newBatchRow } from "./graph.js";

describe("repeat for a list of IDs", () => {
  it("parses lines, commas and semicolons, dropping blanks and duplicates", () => {
    const r = parseIdList("a\n b ,c;;A\n\r\nb\n");
    expect(r.ids).toEqual(["a", "b", "c"]);
    expect(r.dupes).toBe(2);
  });
  it("encodes IDs for a URL path but leaves @ readable", () => {
    expect(encodeBatchId("jo smith@x.edu.au")).toBe("jo%20smith@x.edu.au");
    expect(encodeBatchId("a_b#EXT#@t.onmicrosoft.com")).toBe("a_b%23EXT%23@t.onmicrosoft.com");
  });
  it("fills {id} in the URL and escapes it in the body", () => {
    const r = expandBatchTemplate({ method: "POST", url: "/groups/G/members/$ref", body: '{"@odata.id":"https://graph.microsoft.com/v1.0/directoryObjects/{id}"}', ids: ["u1", 'we"ird'] });
    expect(r).toHaveLength(2);
    const p = JSON.parse(buildBatchPayload(r.map((x) => newBatchRow(x))).json).requests;
    expect(p[0].body["@odata.id"].endsWith("/u1")).toBe(true);
    expect(p[1].body["@odata.id"].endsWith('/we"ird')).toBe(true);
    expect(expandBatchTemplate({ url: "/users/{id}/memberOf", ids: ["x@y.z"] })[0].url).toBe("/users/x@y.z/memberOf");
  });
  it("splits into batches of 20", () => {
    const rows = expandBatchTemplate({ url: "/users/{id}", ids: Array.from({ length: 45 }, (_, i) => "u" + i) });
    expect(splitBatches(rows).map((b) => b.length)).toEqual([20, 20, 5]);
  });
});
