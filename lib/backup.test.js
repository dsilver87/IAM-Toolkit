import { describe, it, expect } from "vitest";
import { buildBackup, parseBackup, mergeSaved } from "./backup.js";
const saved = [{ kind: "saviynt", text: "a.x = 1" }, { kind: "entra", text: '(user.a -eq "b")' }];
describe("backup", () => {
  it("round-trips saved items and settings", () => {
    const r = parseBackup(buildBackup({ savedRules: saved, theme: "dark" }, "0.21.0"));
    expect(r.ok).toBe(true); expect(r.savedRules).toEqual(saved); expect(r.settings).toEqual({ theme: "dark" }); expect(r.skipped).toBe(0);
  });
  it("rejects other JSON and non-JSON", () => {
    expect(parseBackup("nope").ok).toBe(false);
    expect(parseBackup('{"a":1}').ok).toBe(false);
    expect(parseBackup('{"app":"other","savedRules":[]}').ok).toBe(false);
  });
  it("drops malformed items and unknown kinds, and ignores bad settings", () => {
    const r = parseBackup(JSON.stringify({ app: "iam-toolkit", savedRules: [saved[0], { kind: "x", text: "t" }, { kind: "entra" }, null, { kind: "entra", text: "  " }], settings: { theme: "pink", openMode: 5 } }));
    expect(r.savedRules).toEqual([saved[0]]); expect(r.skipped).toBe(4); expect(r.settings).toEqual({ theme: null });
  });
  it("accepts device rules and older backups without them", () => {
    const r = parseBackup(JSON.stringify({ app: "iam-toolkit", savedRules: [{ kind: "entra-device", text: '(device.isRooted -eq true)' }, saved[1]] }));
    expect(r.savedRules).toHaveLength(2); expect(r.skipped).toBe(0);
  });
  it("ignores the old openMode setting", () => { expect(parseBackup(JSON.stringify({ app: "iam-toolkit", savedRules: [], settings: { theme: "light", openMode: "panel" } })).settings).toEqual({ theme: "light" }); });
  it("merges without duplicating", () => {
    const m = mergeSaved(saved, [saved[0], { kind: "saviynt", text: "other" }, { kind: "entra", text: saved[0].text }]);
    expect(m.added).toBe(2); expect(m.duplicates).toBe(1); expect(m.list).toHaveLength(4);
  });
});
