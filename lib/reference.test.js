import { describe, it, expect } from "vitest";
import { SECTIONS, parseImport, mergeEntries, validate, toEntry, fromSaved, endpointRank } from "./reference.js";
const ep = SECTIONS[0], cp = SECTIONS[1];
describe("reference tables", () => {
  it("round-trips an entry through the saved-items shape", () => { const s = toEntry(ep.kind, { name: " Entra ID ", key: "12", note: "x" }); expect(s.name).toBe("Entra ID"); expect(fromSaved(s)).toEqual({ name: "Entra ID", key: "12", system: "", note: "x" }); });
  it("validates", () => {
    expect(validate(ep, { name: "", key: "1" })).toMatch(/name/); expect(validate(ep, { name: "A", key: "" })).toMatch(/key/);
    expect(validate(ep, { name: "a", key: "1" }, [{ name: "A", key: "2" }])).toMatch(/already/);
    expect(validate(cp, { name: "Rehire", key: "65" })).toBe("ok"); expect(validate(cp, { name: "x", key: "abc" })).toMatch(/number/);
    expect(validate(cp, { name: "x", key: "65" }, [{ name: "y", key: "65" }])).toMatch(/already/);
  });
  it("parses imports with or without a header, comma or tab", () => {
    expect(parseImport("name,key\nEntra ID,12\nAD,7")).toEqual([{ name: "Entra ID", key: "12", system: "", note: "" }, { name: "AD", key: "7", system: "", note: "" }]);
    expect(parseImport("Entra ID\t12\tcloud")).toEqual([{ name: "Entra ID", key: "12", system: "", note: "cloud" }]);
    expect(parseImport("ENDPOINTNAME,ENDPOINTKEY\nX,3")).toEqual([{ name: "X", key: "3", system: "", note: "" }]);
    expect(parseImport("name,key,security system,note\nA,1,Entra,hi", ep)).toEqual([{ name: "A", key: "1", system: "Entra", note: "hi" }]);
    expect(parseImport("A\t1\tEntra\thi", ep)).toEqual([{ name: "A", key: "1", system: "Entra", note: "hi" }]);
    expect(parseImport("  ")).toEqual([]);
  });
  it("merges: updates the same name, adds new, skips invalid", () => {
    const saved = [toEntry(ep.kind, { name: "Entra ID", key: "12" })];
    const r = mergeEntries(saved, ep, [{ name: "entra id", key: "13" }, { name: "AD", key: "7" }, { name: "", key: "1" }]);
    expect([r.added, r.updated, r.skipped]).toEqual([1, 1, 1]); expect(fromSaved(r.list[0]).key).toBe("13");
  });
  it("ranks a typed key first", () => { expect(endpointRank("12", [{ name: "AD", key: "7" }, { name: "Entra ID", key: "12" }])).toEqual(["Entra ID"]); expect(endpointRank("en", [{ name: "Exchange", key: "1" }, { name: "Entra ID", key: "2" }])).toEqual(["Entra ID"]); });
});
