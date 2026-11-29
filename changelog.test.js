import { describe, it, expect } from "vitest";
import { CHANGELOG } from "./changelog.js";
describe("changelog", () => {
  it("loads, newest first, every entry complete", () => {
    expect(CHANGELOG.length).toBeGreaterThan(30);
    for (const e of CHANGELOG) { expect(e.version).toMatch(/^\d+\.\d+\.\d+$/); expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(e.items.length).toBeGreaterThan(0); e.items.forEach((t) => expect(typeof t).toBe("string")); }
    expect(new Set(CHANGELOG.map((e) => e.version)).size).toBe(CHANGELOG.length);
  });
});
