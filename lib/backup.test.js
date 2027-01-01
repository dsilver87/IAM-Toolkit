import { describe, it, expect } from "vitest";
import { buildBackup, parseBackup, mergeSaved } from "./backup.js";
const saved = [{ kind: "saviynt", text: "a.x = 1" }, { kind: "entra", text: '(user.a -eq "b")' }];
describe("backup with workflows", () => {
  const wf = { name: "W", steps: [{ type: "sort", mode: "az" }] };
  it("round-trips them and drops bad ones", () => {
    const r = parseBackup(buildBackup({ savedRules: [], workflows: [wf, { name: "bad", steps: [{ type: "nope" }] }] }, "1"));
    expect(r.settings.workflows).toEqual([wf]);
    expect(parseBackup(buildBackup({ savedRules: [] }, "1")).settings.workflows).toBeUndefined();
  });
});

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
  it("carries the References dropdown order and drops bad values", () => {
    const r = parseBackup(buildBackup({ savedRules: saved, theme: null, refOrder: { endpoints: "az", abc123: "listed", bad: "x", "no way": "az" } }, "1"));
    expect(r.settings.refOrder).toEqual({ endpoints: "az", abc123: "listed" });
    expect(parseBackup(buildBackup({ savedRules: saved }, "1")).settings).toEqual({ theme: null });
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

describe("backup keeps names and fill items", () => {
  it("round-trips a saved name and a fill item", () => {
    const items = [{ kind: "saviynt-csv", text: "a,b", name: "My set" }, { kind: "fill-item", text: "Rehire", name: "Rehire flag" }, { kind: "saviynt", text: "x" }];
    const r = parseBackup(buildBackup({ savedRules: items }, "1"));
    expect(r.savedRules).toEqual(items);
  });
});

describe("backup carries saved Merge CSV setups", () => {
  const c = { name: "Endpoint x type", cols: ["Endpoint Name", "Task Type"], sort: { by: "n", dir: -1 }, view: "grouped", totals: true };
  it("round trips them and drops junk", () => {
    const r = parseBackup(buildBackup({ savedRules: [], mergeCombos: [c, { name: "", cols: [] }] }, "1.3.1"));
    expect(r.ok).toBe(true); expect(r.settings.mergeCombos).toEqual([c]);
  });
  it("leaves them out when there are none", () => { expect(parseBackup(buildBackup({ savedRules: [] }, "1.3.1")).settings.mergeCombos).toBeUndefined(); });
});

describe("find and replace presets in a backup", () => {
  it("round-trip and drop bad entries", () => {
    const r = parseBackup(buildBackup({ savedRules: [], findPresets: [{ name: "A", find: "x", repl: "y", regex: true }, { name: "", find: "z" }] }, "1"));
    expect(r.settings.findPresets).toEqual([{ name: "A", find: "x", repl: "y", regex: true, ic: false }]);
  });
  it("are left out when there are none", () => { expect(parseBackup(buildBackup({ savedRules: [] }, "1")).settings.findPresets).toBeUndefined(); });
});
