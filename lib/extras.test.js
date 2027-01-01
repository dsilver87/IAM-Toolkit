import { describe, it, expect } from "vitest";
import { cleanQuickAdds, mergeQuickAdds, cleanPins, mergePins, cleanBool, DEFAULT_QUICK, MAX_QUICK } from "./extras.js";
import { buildBackup, parseBackup } from "./backup.js";
import { toItems, fromItems, syncOnce } from "./foldersync.js";

describe("quick adds", () => {
  it("cleans names and column lists, and drops blanks and repeats", () => {
    expect(cleanQuickAdds([{ name: "  Identity ", cols: " username , email,, " }, { name: "", cols: "x" }, { name: "Empty", cols: " , " }, { name: "identity", cols: "y" }, null, { name: "A".repeat(40), cols: "a" }]))
      .toEqual([{ name: "Identity", cols: "username,email" }, { name: "A".repeat(24), cols: "a" }]);
    expect(cleanQuickAdds("nope")).toEqual([]);
  });
  it("caps the list", () => { expect(cleanQuickAdds(Array.from({ length: 30 }, (_, i) => ({ name: "n" + i, cols: "c" }))).length).toBe(MAX_QUICK); });
  it("merges by name", () => { expect(mergeQuickAdds(DEFAULT_QUICK, [{ name: "identity", cols: "x" }, { name: "Mine", cols: "a,b" }])).toEqual({ list: [...DEFAULT_QUICK, { name: "Mine", cols: "a,b" }], added: 1 }); });
  it("the built-in ones are valid as they are", () => { expect(cleanQuickAdds(DEFAULT_QUICK)).toEqual(DEFAULT_QUICK); });
});
describe("pinned zones and switches", () => {
  it("keeps valid zone names, once each, up to six", () => {
    expect(cleanPins(["Australia/Brisbane", "UTC", "UTC", "America/Argentina/Buenos_Aires", "bad zone", "../x", 5, "Etc/GMT+10"])).toEqual(["Australia/Brisbane", "UTC", "America/Argentina/Buenos_Aires", "Etc/GMT+10"]);
    expect(cleanPins(Array.from({ length: 9 }, (_, i) => "Zone/N" + i)).length).toBe(6);
  });
  it("merges pins", () => { expect(mergePins(["UTC"], ["UTC", "Europe/London"])).toEqual({ list: ["UTC", "Europe/London"], added: 1 }); });
  it("booleans are only real booleans", () => { expect([true, false, "true", 1, null].map(cleanBool)).toEqual([true, false, null, null, null]); });
});
describe("backup and sync carry them", () => {
  const extra = { csvQuickAdds: [{ name: "Mine", cols: "a,b" }], tzPins: ["UTC"], showExamples: false, bracketSteppers: true };
  it("backup round-trips them, including false", () => {
    const r = parseBackup(buildBackup({ savedRules: [], ...extra }, "1"));
    expect(r.settings).toMatchObject(extra);
    const none = parseBackup(buildBackup({ savedRules: [] }, "1")).settings;
    expect(none).not.toHaveProperty("csvQuickAdds"); expect(none).not.toHaveProperty("showExamples"); expect(none).not.toHaveProperty("bracketSteppers"); expect(none).not.toHaveProperty("tzPins");
  });
  it("sync items round-trip", () => {
    const st = fromItems(toItems({ savedRules: [], ...extra }));
    expect(st).toMatchObject(extra);
    expect(fromItems(toItems({ savedRules: [] }))).toMatchObject({ csvQuickAdds: [], tzPins: [], showExamples: null, bracketSteppers: null });
  });
  it("a deleted quick add or pin goes to the other computer; a preference changes there too", async () => {
    const mk = (state, fs = new Map()) => { const r = { fs, state, base: {} }; r.run = async () => { const x = await syncOnce({ list: async () => [...r.fs].map(([path, text]) => ({ path, text })), put: async (p, tx) => { r.fs.set(p, tx); }, remove: async (p) => { r.fs.delete(p); }, readOld: async () => null, archiveOld: async () => {}, getState: async () => r.state, setState: async (s) => { r.state = s; }, base: r.base, version: "1" }); r.base = x.base; return x; }; return r; };
    const a = mk({ savedRules: [], theme: null, accent: null, accent2: null, accentPairs: [], mergeCombos: [], findPresets: [], workflows: [], refOrder: {}, ...extra, csvQuickAdds: [{ name: "Mine", cols: "a,b" }, { name: "Two", cols: "c" }], tzPins: ["UTC", "Europe/London"] });
    await a.run();
    const b = mk({ ...a.state, csvQuickAdds: [], tzPins: [], showExamples: null, bracketSteppers: null }, a.fs); await b.run();
    expect(b.state.csvQuickAdds.map((q) => q.name)).toEqual(["Mine", "Two"]); expect(b.state.tzPins).toEqual(["UTC", "Europe/London"]); expect(b.state.showExamples).toBe(false); expect(b.state.bracketSteppers).toBe(true);
    b.state = { ...b.state, csvQuickAdds: [{ name: "Mine", cols: "a,b" }], tzPins: ["UTC"], showExamples: true }; await b.run();
    await a.run();
    expect(a.state.csvQuickAdds.map((q) => q.name)).toEqual(["Mine"]); expect(a.state.tzPins).toEqual(["UTC"]); expect(a.state.showExamples).toBe(true);
  });
});
