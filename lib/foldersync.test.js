import { describe, it, expect } from "vitest";
import { syncOnce, toItems, fromItems, mergeItems } from "./foldersync.js";
import { buildBackup } from "./backup.js";

const rule = (text, name) => ({ kind: "saviynt", text, ...(name ? { name } : {}) });
const blank = { savedRules: [], theme: null, accent: null, accent2: null, accentPairs: [], mergeCombos: [], refOrder: {} };
// A fake browser + folder pair. The folder is a Map of path -> text, so two rigs can share one.
function rig(local, folder = new Map(), base = {}) {
  const r = { state: { ...blank, ...local }, fs: folder, base, writes: 0, sets: 0, old: null, archived: null, removed: [] };
  r.io = () => ({
    list: async () => [...r.fs].filter(([p]) => !p.startsWith("_deleted/")).map(([path, text]) => ({ path, text })),
    put: async (p, t) => { r.fs.set(p, t); r.writes++; },
    remove: async (p, toDeleted) => { if (toDeleted) r.fs.set("_deleted/" + p, r.fs.get(p)); r.fs.delete(p); r.removed.push([p, toDeleted]); },
    readOld: async () => r.old, archiveOld: async (t) => { r.archived = t; r.old = null; },
    getState: async () => r.state, setState: async (s) => { r.state = s; r.sets++; }, base: r.base, version: "t" });
  r.run = async () => { const x = await syncOnce(r.io()); if (x.ok) r.base = x.base; return x; };
  r.files = () => [...r.fs.keys()].filter((k) => !k.startsWith("_deleted/"));
  return r;
}

describe("items", () => {
  it("round-trips state", () => {
    const st = { ...blank, savedRules: [rule("a"), rule("b", "B")], theme: "dark", accent: "#112233", accentPairs: [{ name: "P", p: "#112233", s: null }], refOrder: { t1: "az" } };
    const back = fromItems(toItems(st));
    expect(back.savedRules).toEqual(st.savedRules); expect(back.theme).toBe("dark"); expect(back.accent).toBe("#112233");
    expect(back.accentPairs).toEqual(st.accentPairs); expect(back.refOrder).toEqual({ t1: "az" });
  });
});

describe("find and replace presets", () => {
  const fp = { name: "Text inside ( )", find: "x", repl: "$1", regex: true, ic: false };
  it("travel through the folder and come back on a clean install", async () => {
    const a = rig({ findPresets: [fp] }); await a.run();
    expect(a.files().some((f) => f.startsWith("find-and-replace/"))).toBe(true);
    const b = rig({}, a.fs); await b.run();
    expect(b.state.findPresets).toEqual([fp]);
  });
  it("a deleted preset is removed on the other computer", async () => {
    const a = rig({ findPresets: [fp] }); await a.run();
    const b = rig({}, a.fs); await b.run();
    b.state = { ...b.state, findPresets: [] }; await b.run();
    await a.run(); expect(a.state.findPresets).toEqual([]);
  });
});

describe("workflows", () => {
  const wf = { name: "Users to SQL", steps: [{ type: "column", col: "User", header: "auto" }, { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }] };
  it("travel through the folder and come back on a clean install", async () => {
    const a = rig({ workflows: [wf] }); await a.run();
    expect(a.files().some((f) => f.startsWith("workflows/"))).toBe(true);
    const b = rig({}, a.fs); await b.run();
    expect(b.state.workflows).toEqual([wf]);
  });
  it("a deleted workflow is removed on the other computer", async () => {
    const a = rig({ workflows: [wf] }); await a.run();
    const b = rig({}, a.fs); await b.run();
    b.state = { ...b.state, workflows: [] }; await b.run();
    await a.run(); expect(a.state.workflows).toEqual([]);
  });
});

describe("mergeItems", () => {
  const M = (o) => new Map(Object.entries(o));
  it("new on either side is added to both", () => {
    const m = mergeItems(M({ a: 1 }), M({ b: 2 }), {});
    expect([...m.fin.keys()].sort()).toEqual(["a", "b"]); expect(m.toRemote && m.toLocal).toBe(true);
  });
  it("identical items need nothing", () => {
    const m = mergeItems(M({ a: 1 }), M({ a: 1 }), {});
    expect(m.toRemote || m.toLocal).toBe(false);
  });
  it("a remote edit comes in, a local edit goes out", () => {
    const base = mergeItems(M({ a: 1 }), M({ a: 1 }), {}).base;
    const inn = mergeItems(M({ a: 1 }), M({ a: 2 }), base); expect(inn.fin.get("a")).toBe(2); expect(inn.toLocal).toBe(true); expect(inn.toRemote).toBe(false);
    const out = mergeItems(M({ a: 3 }), M({ a: 1 }), base); expect(out.fin.get("a")).toBe(3); expect(out.toRemote).toBe(true); expect(out.toLocal).toBe(false);
  });
  it("both edited: this browser wins and it is counted", () => {
    const base = mergeItems(M({ a: 1 }), M({ a: 1 }), {}).base;
    const m = mergeItems(M({ a: 3 }), M({ a: 2 }), base);
    expect(m.fin.get("a")).toBe(3); expect(m.counts.conflicts).toBe(1);
  });
  it("deletions pass through only when the other side is unchanged", () => {
    const base = mergeItems(M({ a: 1, b: 1 }), M({ a: 1, b: 1 }), {}).base;
    const delHere = mergeItems(M({ b: 1 }), M({ a: 1, b: 1 }), base); expect([...delHere.fin.keys()]).toEqual(["b"]); expect(delHere.toRemote).toBe(true);
    const delThere = mergeItems(M({ a: 1, b: 1 }), M({ b: 1 }), base); expect([...delThere.fin.keys()]).toEqual(["b"]); expect(delThere.toLocal).toBe(true);
    // deleted there but edited here: keep the edit
    const keep = mergeItems(M({ a: 9, b: 1 }), M({ b: 1 }), base); expect(keep.fin.get("a")).toBe(9);
    // deleted here but edited there: bring the edit back
    const back = mergeItems(M({ b: 1 }), M({ a: 7, b: 1 }), base); expect(back.fin.get("a")).toBe(7);
  });
});

describe("fingerprints ignore key order", () => {
  it("an item whose keys come back in another order is not a change", async () => {
    const a = rig({ savedRules: [{ kind: "saviynt", text: "x", name: "N" }] }); await a.run(); const w = a.writes;
    a.state = { ...a.state, savedRules: [{ kind: "saviynt", name: "N", text: "x" }] };
    const x = await a.run(); expect(a.writes).toBe(w); expect(x.message).toMatch(/nothing to change/);
  });
});

describe("syncOnce (one file per item)", () => {
  it("first sync writes one file per item and an options file", async () => {
    const r = rig({ savedRules: [rule("x"), rule("y", "Why")], theme: "dark" });
    const x = await r.run();
    expect(x.ok).toBe(true); expect(r.sets).toBe(0);
    expect(r.files().filter((f) => f.startsWith("saved/"))).toHaveLength(2);
    expect(r.files().some((f) => f.startsWith("saved/saviynt - Why ["))).toBe(true);
    expect(JSON.parse(r.fs.get("options.json")).items["set:theme"]).toBe("dark");
  });
  it("a second sync with no changes writes nothing", async () => {
    const r = rig({ savedRules: [rule("x")], theme: "dark" }); await r.run(); const w = r.writes; await r.run();
    expect(r.writes).toBe(w); expect(r.sets).toBe(0);
  });
  it("a fresh browser (after a reinstall) restores everything from the folder", async () => {
    const a = rig({ savedRules: [rule("x", "X"), rule("y")], theme: "light", accent: "#aabbcc", accentPairs: [{ name: "P", p: "#aabbcc", s: "#112233" }] });
    await a.run();
    const b = rig({}, a.fs); const x = await b.run();
    expect(x.changed).toBe(true); expect(b.state.savedRules).toHaveLength(2); expect(b.state.theme).toBe("light"); expect(b.state.accent).toBe("#aabbcc"); expect(b.state.accentPairs[0].name).toBe("P");
    expect(b.writes).toBe(0);
  });
  it("two computers editing different items don't overwrite each other", async () => {
    const a = rig({ savedRules: [rule("one"), rule("two")] }); await a.run();
    const b = rig({}, a.fs); await b.run();
    // both change something while apart, then each syncs
    a.state = { ...a.state, savedRules: [...a.state.savedRules, rule("from a")] };
    b.state = { ...b.state, savedRules: [...b.state.savedRules, rule("from b")] };
    await a.run(); await b.run(); await a.run();
    expect(a.state.savedRules.map((s) => s.text).sort()).toEqual(["from a", "from b", "one", "two"]);
    expect(b.state.savedRules.map((s) => s.text).sort()).toEqual(["from a", "from b", "one", "two"]);
  });
  it("two computers stay in step, including deletes, and a deleted item's file goes to _deleted", async () => {
    const a = rig({ savedRules: [rule("one"), rule("two")] }); await a.run();
    const b = rig({}, a.fs); await b.run();
    b.state = { ...b.state, savedRules: [rule("two"), rule("three")] }; await b.run();
    await a.run();
    expect(a.state.savedRules.map((s) => s.text).sort()).toEqual(["three", "two"]);
    expect([...a.fs.keys()].some((k) => k.startsWith("_deleted/saved/"))).toBe(true);
  });
  it("renaming an item renames its file instead of leaving a copy", async () => {
    const a = rig({ savedRules: [rule("x", "Old")] }); await a.run();
    a.state = { ...a.state, savedRules: [rule("x", "New")] }; await a.run();
    const saved = a.files().filter((f) => f.startsWith("saved/")); expect(saved).toHaveLength(1); expect(saved[0]).toContain("New");
  });
  it("a setting reset to default is passed on", async () => {
    const a = rig({ theme: "dark" }); await a.run();
    const b = rig({}, a.fs); await b.run(); expect(b.state.theme).toBe("dark");
    b.state = { ...b.state, theme: null }; await b.run();
    await a.run(); expect(a.state.theme).toBeNull();
  });
  it("leaves an unreadable file alone and keeps going with the rest", async () => {
    const a = rig({ savedRules: [rule("x")] }); await a.run();
    a.fs.set("saved/broken.json", "not json"); a.state = { ...a.state, savedRules: [rule("x"), rule("y")] };
    const x = await a.run(); expect(x.ok).toBe(true); expect(x.message).toMatch(/1 file in the folder couldn't be read/); expect(a.fs.get("saved/broken.json")).toBe("not json"); expect(a.files().filter((f) => f.startsWith("saved/") && f !== "saved/broken.json")).toHaveLength(2);
  });
  it("stops when nothing in the folder is readable", async () => {
    const r = rig({ savedRules: [rule("x")] }, new Map([["saved/a.json", "not json"]]));
    const x = await r.run(); expect(x.ok).toBe(false); expect(r.writes).toBe(0);
  });
  it("leaves a file from another app alone", async () => {
    const r = rig({}, new Map([["saved/a.json", JSON.stringify({ app: "other", key: "rule:x", value: {} })]]));
    expect((await r.run()).ok).toBe(false); expect(r.writes).toBe(0);
  });
  it("drops a hand-edited item that isn't valid, without touching its file", async () => {
    const a = rig({ savedRules: [rule("x")] }); await a.run();
    a.fs.set("saved/bad [1].json", JSON.stringify({ app: "iam-toolkit", format: 1, key: "rule:nokind\u0000zzz", value: { kind: "nokind", text: "zzz" } }));
    const b = rig({}, a.fs); const x = await b.run(); expect(x.ok).toBe(true); expect(b.state.savedRules.map((s) => s.text)).toEqual(["x"]); expect(a.fs.has("saved/bad [1].json")).toBe(true);
  });
  it("moves an old single sync file into separate files once", async () => {
    const legacy = buildBackup({ savedRules: [rule("old one"), rule("old two", "Two")], theme: "dark" }, "1");
    const r = rig({}); r.old = legacy;
    const x = await r.run();
    expect(x.ok).toBe(true); expect(x.message).toMatch(/Moved the old sync file/); expect(r.archived).toBe(legacy);
    expect(r.state.savedRules.map((s) => s.text).sort()).toEqual(["old one", "old two"]); expect(r.state.theme).toBe("dark");
    expect(r.files().filter((f) => f.startsWith("saved/"))).toHaveLength(2);
    r.old = legacy; const again = await rig({}, r.fs).run(); expect(again.message).not.toMatch(/Moved/);   // once the new layout exists the old file is ignored
  });
  it("leaves an unreadable old sync file alone", async () => {
    const r = rig({ savedRules: [rule("x")] }); r.old = "nope"; const x = await r.run(); expect(x.ok).toBe(false); expect(r.archived).toBeNull(); expect(r.writes).toBe(0);
  });
});
