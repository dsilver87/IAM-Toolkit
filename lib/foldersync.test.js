import { describe, it, expect } from "vitest";
import { syncOnce, toItems, fromItems, mergeItems } from "./foldersync.js";

const rule = (text, name) => ({ kind: "saviynt", text, ...(name ? { name } : {}) });
const blank = { savedRules: [], theme: null, accent: null, accent2: null, accentPairs: [], mergeCombos: [], refOrder: {} };
// A fake browser + folder pair
function rig(local, file = null, base = {}) {
  const r = { state: { ...blank, ...local }, file, base, writes: 0, sets: 0 };
  r.io = () => ({ read: async () => r.file, write: async (t) => { r.file = t; r.writes++; }, getState: async () => r.state, setState: async (s) => { r.state = s; r.sets++; }, base: r.base, version: "t" });
  r.run = async () => { const x = await syncOnce(r.io()); if (x.ok) r.base = x.base; return x; };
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
  it("travel through the sync file and come back on a clean install", async () => {
    const a = rig({ findPresets: [fp] }); await a.run();
    expect(JSON.parse(a.file).settings.findPresets).toHaveLength(1);
    const b = rig({}, a.file); await b.run();
    expect(b.state.findPresets).toEqual([fp]);
  });
  it("a deleted preset is removed on the other computer", async () => {
    const a = rig({ findPresets: [fp] }); await a.run();
    const b = rig({}, a.file); await b.run();
    b.state = { ...b.state, findPresets: [] }; await b.run();
    a.file = b.file; await a.run(); expect(a.state.findPresets).toEqual([]);
  });
});

describe("workflows", () => {
  const wf = { name: "Users to SQL", steps: [{ type: "column", col: "User", header: "auto" }, { type: "sql", quote: true, brackets: true, multiline: false, dedupe: true, chunk: 0 }] };
  it("travel through the sync file and come back on a clean install", async () => {
    const a = rig({ workflows: [wf] }); await a.run();
    expect(JSON.parse(a.file).settings.workflows).toHaveLength(1);
    const b = rig({}, a.file); await b.run();
    expect(b.state.workflows).toEqual([wf]);
  });
  it("a deleted workflow is removed on the other computer", async () => {
    const a = rig({ workflows: [wf] }); await a.run();
    const b = rig({}, a.file); await b.run();
    b.state = { ...b.state, workflows: [] }; await b.run();
    a.file = b.file; await a.run(); expect(a.state.workflows).toEqual([]);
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

describe("syncOnce", () => {
  it("first sync creates the file from this browser", async () => {
    const r = rig({ savedRules: [rule("x")], theme: "dark" });
    const x = await r.run();
    expect(x.ok).toBe(true); expect(r.writes).toBe(1); expect(r.sets).toBe(0);
    expect(JSON.parse(r.file).savedRules).toHaveLength(1); expect(JSON.parse(r.file).settings.theme).toBe("dark");
  });
  it("a second sync with no changes writes nothing", async () => {
    const r = rig({ savedRules: [rule("x")] }); await r.run(); await r.run();
    expect(r.writes).toBe(1); expect(r.sets).toBe(0);
  });
  it("a fresh browser (after a reinstall) restores everything from the folder", async () => {
    const a = rig({ savedRules: [rule("x", "X"), rule("y")], theme: "light", accent: "#aabbcc", accentPairs: [{ name: "P", p: "#aabbcc", s: "#112233" }] });
    await a.run();
    const b = rig({}, a.file);
    const x = await b.run();
    expect(x.changed).toBe(true); expect(b.state.savedRules).toHaveLength(2); expect(b.state.theme).toBe("light"); expect(b.state.accent).toBe("#aabbcc"); expect(b.state.accentPairs[0].name).toBe("P");
    expect(b.writes).toBe(0);
  });
  it("two computers stay in step, including deletes", async () => {
    const a = rig({ savedRules: [rule("one"), rule("two")] }); await a.run();
    const b = rig({}, a.file); await b.run();
    // b deletes "one" and adds "three"
    b.state = { ...b.state, savedRules: [rule("two"), rule("three")] }; await b.run();
    await a.run(); // the folder is the shared file
    a.file = b.file; await a.run();
    expect(a.state.savedRules.map((s) => s.text).sort()).toEqual(["three", "two"]);
  });
  it("keeps the previous file text for undo", async () => { const r = rig({ savedRules: [rule("x")] }); let prev = "unset"; const io = r.io(); const w = io.write; io.write = async (t, p) => { prev = p; return w(t, p); }; await syncOnce(io); expect(prev).toBe(null); });
  it("a setting reset to default is passed on", async () => {
    const a = rig({ theme: "dark" }); await a.run();
    const b = rig({}, a.file); await b.run(); expect(b.state.theme).toBe("dark");
    b.state = { ...b.state, theme: null }; await b.run();
    expect(JSON.parse(b.file).settings.theme).toBeNull();
    a.file = b.file; await a.run(); expect(a.state.theme).toBeNull();
  });
  it("leaves an unreadable file alone", async () => {
    const r = rig({ savedRules: [rule("x")] }, "not json");
    const x = await r.run();
    expect(x.ok).toBe(false); expect(r.file).toBe("not json"); expect(r.writes).toBe(0);
  });
  it("leaves a file from another app alone", async () => {
    const r = rig({}, JSON.stringify({ app: "other", savedRules: [] }));
    expect((await r.run()).ok).toBe(false); expect(r.writes).toBe(0);
  });
});
