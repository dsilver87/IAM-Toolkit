import { describe, it, expect } from "vitest";
import { planMigration, SCHEMA_VERSION } from "./schema.js";
import { buildBackup, parseBackup } from "./backup.js";
import { cleanWorkspaces, mergeWorkspaces, matchFields, limitViews, MAX_FIELD, NO_SAVE } from "./workspaces.js";
import { toItems, fromItems, syncOnce } from "./foldersync.js";
const TOOLS = [{ id: "saviynt-user-import-csv", sec: "Saviynt", name: "User import CSV" }, { id: "saviynt-saviynt-rule-builder", sec: "Saviynt", name: "Saviynt rule builder" }, { id: "time-time-converter", sec: "Time", name: "Time converter" }];
describe("migration", () => {
  it("maps an old tool id and removes legacy keys", () => {
    const p = planMigration({ lastTool: "saviynt-csv", lastTabName: "Saviynt", "sub:saviynt": "x", savedRules: [] }, TOOLS);
    expect(p.set).toEqual({ schemaVersion: SCHEMA_VERSION, lastTool: "saviynt-user-import-csv" });
    expect(p.remove.sort()).toEqual(["lastTabName", "sub:saviynt"]);
  });
  it("works out the tool from an old tab name and sub-tab", () => {
    const p = planMigration({ lastTabName: "Rule builders", "sub:rules": "Saviynt", "sub:saviynt": "Saviynt rule builder" }, TOOLS);
    expect(p.set.lastTool).toBe("saviynt-saviynt-rule-builder");
  });
  it("leaves a valid lastTool and a current store alone", () => {
    expect(planMigration({ lastTool: "time-time-converter" }, TOOLS).set).toEqual({ schemaVersion: 2 });
    const cur = planMigration({ schemaVersion: 2, lastTool: "nope" }, TOOLS);
    expect(cur.set).toEqual({}); expect(cur.remove).toEqual([]);
  });
  it("drops an unknown lastTool and never touches a newer store", () => {
    expect(planMigration({ lastTool: "gone" }, TOOLS).remove).toContain("lastTool");
    const n = planMigration({ schemaVersion: 9 }, TOOLS); expect(n.newer).toBe(true); expect(n.set).toEqual({});
  });
  it("handles an empty store", () => { expect(planMigration({}, TOOLS).set).toEqual({ schemaVersion: 2 }); });
});
describe("backup format 2", () => {
  const ws = [{ name: "Term 1", tool: "time-time-converter", saved: "2027-01-02", views: { "time-time-converter": [{ i: 0, s: "input|text|Value", v: "abc" }] } }];
  it("writes format 2 and round-trips workspaces", () => {
    const t = buildBackup({ workspaces: ws }, "2.0.0");
    expect(JSON.parse(t).format).toBe(2);
    expect(parseBackup(t).settings.workspaces).toEqual(ws);
  });
  it("accepts older backups with no format and refuses newer ones", () => {
    expect(parseBackup(JSON.stringify({ app: "iam-toolkit", savedRules: [] })).ok).toBe(true);
    const r = parseBackup(JSON.stringify({ app: "iam-toolkit", format: 3, savedRules: [] })); expect(r.ok).toBe(false); expect(r.error).toMatch(/newer/);
  });
});
describe("workspaces", () => {
  it("cleans, drops duplicates and bad fields", () => {
    const c = cleanWorkspaces([{ name: " A  b ", tool: "t", saved: "2027-01-02", views: { t: [{ i: 0, s: "x", v: "1" }, { i: -1, s: "x", v: "no" }, { i: 1, s: "x", v: 5 }] } }, { name: "a b", tool: "t" }, { name: "", tool: "t" }, { name: "n", tool: "" }]);
    expect(c).toHaveLength(1); expect(c[0].name).toBe("A b"); expect(c[0].views.t).toHaveLength(1);
  });
  it("merges by name", () => { const m = mergeWorkspaces([{ name: "A", tool: "t", views: {} }], [{ name: "a", tool: "t", views: {} }, { name: "B", tool: "t", views: {} }]); expect(m.added).toBe(1); expect(m.list).toHaveLength(2); });
  it("matches fields by position then by kind", () => {
    const cur = [{ s: "a" }, { s: "b" }, { s: "c" }];
    expect(matchFields([{ i: 0, s: "a", v: "" }, { i: 1, s: "c", v: "" }], cur).map((x) => x.index)).toEqual([0, 2]);
    expect(matchFields([{ i: 5, s: "z", v: "" }], cur)).toEqual([]);
  });
  it("leaves out oversize fields", () => {
    const r = limitViews({ t: [{ i: 0, s: "a", v: "x".repeat(MAX_FIELD + 1) }, { i: 1, s: "b", v: "ok" }] });
    expect(r.skipped).toBe(1); expect(r.views.t).toHaveLength(1);
  });
  it("syncs through the folder items", () => {
    const st = { workspaces: [{ name: "A", tool: "t", saved: "", views: {} }] };
    const back = fromItems(toItems(st)); expect(back.workspaces).toHaveLength(1);
  });
});

describe("workspaces never hold secrets", () => {
  it("drops the password and JWT tools from a workspace, including ones loaded from a backup or the sync folder", () => {
    const f = [{ i: 0, s: "input|text|x", v: "hunter2" }];
    const ws = cleanWorkspaces([{ name: "A", tool: "tools-lists", saved: "2027-01-01", views: { "tools-list-editor": f, "tools-password-generator": f, "decoders-jwt": f } }]);
    expect(Object.keys(ws[0].views)).toEqual(["tools-list-editor"]);
    expect(NO_SAVE).toContain("decoders-jwt");
  });
});

import { cleanWorkspaces as _cw, ID_ALIASES as _ida } from "./workspaces.js";
describe("renamed tool ids", () => {
  it("maps the old Analytics builder id in saved workspaces", () => {
    const [w] = _cw([{ name: "a", tool: "saviynt-analytics-builder", saved: "2027-01-02", views: { "saviynt-analytics-builder": [{ i: 0, s: "textarea", v: "y" }] } }]);
    expect(w.tool).toBe("saviynt-sql-query-builder");
    expect(Object.keys(w.views)).toContain("saviynt-sql-query-builder");
    expect(_ida["saviynt-analytics-builder"]).toBe("saviynt-sql-query-builder");
  });
});
