import { describe, it, expect } from "vitest";
import { rankOptions } from "./suggest.js";

const CP = Array.from({ length: 65 }, (_, i) => `customproperty${i + 1}`);
const OPTS = ["username", "firstname", "email", "employeeType", "startdate", ...CP];

describe("rankOptions", () => {
  it("the full name finds only that property, not customproperty6 or 60-64", () => {
    expect(rankOptions("customproperty65", OPTS)).toEqual(["customproperty65"]);
  });
  it("a bare number finds that custom property", () => {
    expect(rankOptions("65", OPTS)).toEqual(["customproperty65"]);
    expect(rankOptions("5", OPTS)[0]).toBe("customproperty5");
  });
  it("a short number lists the exact one first, then the rest that contain it", () => {
    const r = rankOptions("6", OPTS);
    expect(r[0]).toBe("customproperty6");
    expect(r).toContain("customproperty65"); expect(r).not.toContain("customproperty7");
  });
  it("ignores case, spaces and punctuation", () => {
    expect(rankOptions("Custom Property 14", OPTS)).toEqual(["customproperty14"]);
    expect(rankOptions("custom_property-14", OPTS)).toEqual(["customproperty14"]);
  });
  it("prefers starts-with over contains, and exact over both", () => {
    const o = ["employeeType", "type", "typeahead", "mytype"];
    expect(rankOptions("type", o)).toEqual(["type", "typeahead", "mytype", "employeeType"]);
  });
  it("returns everything for an empty query and honours the limit", () => {
    expect(rankOptions("", OPTS).length).toBe(OPTS.length);
    expect(rankOptions("  ", OPTS, 3)).toEqual(OPTS.slice(0, 3));
    expect(rankOptions("custom", OPTS, 5).length).toBe(5);
  });
  it("returns nothing when nothing matches", () => { expect(rankOptions("zzz", OPTS)).toEqual([]); });
});
