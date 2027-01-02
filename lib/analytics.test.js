import { describe, it, expect } from "vitest";
import { newState, buildSql, parseSql, setTable, setFrom, setActionable, setCount, newCond, selectList, fixedCols, lockedCols, treeOf, defaultCols, defaultTables, tablesOn, EXAMPLES, colInfo, ENUMS, orderOf, countName, validName } from "./analytics.js";

const base = (o = {}) => ({ ...newState(o.from), ...o, cols: o.actionable ? (o.cols || []) : [...defaultCols(o.from || "users"), ...(o.cols || [])] });
const sql = (s) => buildSql(s).sql;

describe("base query", () => {
  it("is your base query: users, user_accounts, accounts, endpoints, all INNER", () => {
    expect(sql(newState())).toBe("SELECT u.username\nFROM users u\nINNER JOIN user_accounts ua ON ua.userkey = u.userkey\nINNER JOIN accounts a ON a.accountkey = ua.accountkey\nINNER JOIN endpoints e ON e.endpointkey = a.endpointkey");
  });
  it("adds picked columns after the username and aliases a clash", () => {
    expect(selectList(base({ cols: ["u.employeeType", "e.displayName", "a.displayName"] }))).toEqual(["u.username", "u.employeeType", "e.displayName", "a.displayName AS a_displayName"]);
  });
});

describe("per-table joins", () => {
  it("each table can be INNER or LEFT, and the manager is always LEFT", () => {
    let s = setTable(newState(), "e", false).state; s = setTable(s, "m", true).state;
    s.tables.a = "LEFT";
    expect(sql(s)).toContain("LEFT JOIN accounts a ON a.accountkey = ua.accountkey");
    expect(sql(s)).toContain("LEFT JOIN users m ON m.userkey = u.manager");
    expect(sql(s)).not.toContain("endpoints");
  });
  it("turning a table off removes the tables that hang off it and the columns and conditions that use them", () => {
    let s = base({ cols: ["e.endpointname"], conds: [newCond({ col: "e.endpointname", op: "eq", val: "x" })] });
    const r = setTable(s, "a", false); expect(r.removed).toBe(2); expect(r.state.tables).toEqual({ ua: "INNER" }); expect(r.state.cols).toEqual(["u.username"]);
  });
  it("turning on a table turns on what it needs", () => {
    const r = setTable(newState("endpoints"), "u", true).state; expect(Object.keys(r.tables).sort()).toEqual(["a", "u", "ua"]);
  });
  it("a LEFT table filtered with a normal condition gets a note", () => {
    const s = base({ tables: { ua: "LEFT", a: "LEFT" }, conds: [newCond({ col: "a.status", op: "eq", val: "x" })] });
    expect(buildSql(s).notes.join(" ")).toMatch(/works like an INNER JOIN/);
  });
});

describe("Start from", () => {
  it("accounts: users joined LEFT, username then a.name", () => {
    const s = newState("accounts");
    expect(sql(s)).toBe("SELECT u.username, a.name\nFROM accounts a\nLEFT JOIN user_accounts ua ON ua.accountkey = a.accountkey\nLEFT JOIN users u ON u.userkey = ua.userkey\nINNER JOIN endpoints e ON e.endpointkey = a.endpointkey");
  });
  it("endpoints: starts alone with its name", () => {
    expect(sql(newState("endpoints"))).toBe("SELECT e.endpointname\nFROM endpoints e");
  });
  it("endpoints can bring in accounts, then users", () => {
    let s = setTable(newState("endpoints"), "u", true).state;
    expect(sql(s)).toContain("INNER JOIN accounts a ON a.endpointkey = e.endpointkey");
    expect(sql(s)).toContain("INNER JOIN users u ON u.userkey = ua.userkey");
  });
  it("security systems hang off endpoints from every start", () => {
    for (const f of ["users", "accounts", "endpoints"]) { let s = newState(f); s = setTable(s, "ss", true).state; expect(sql(s)).toContain("ss.systemkey = e.securitysystemkey"); expect(tablesOn(s)).toContain("e"); }
  });
  it("switching start resets the tables, keeps optional ones that still fit, and drops columns that no longer apply", () => {
    let s = setTable(newState(), "m", true).state; s.cols = ["u.username", "m.email"];
    const r = setFrom(s, "endpoints"); expect(r.state.from).toBe("endpoints"); expect(r.state.tables).toEqual({}); expect(r.removed).toBe(2); expect(r.state.cols).toEqual(["e.endpointname"]);
    const back = setFrom(setFrom(newState(), "accounts").state, "users"); expect(back.state.tables).toEqual(defaultTables("users"));
  });
  it("starting from endpoints turns Actionable off when accounts are not joined", () => {
    const s = setFrom(setActionable(newState(), true), "endpoints").state; expect(s.actionable).toBe(false);
  });
});

describe("tree", () => {
  it("lists the tables depth first with their depth", () => {
    expect(treeOf(newState()).map((t) => t.alias + t.depth)).toEqual(["ua0", "a1", "e2", "ss3", "ae2", "ev3", "et4", "te3", "t2", "m0"]);
    expect(treeOf(newState("endpoints")).map((t) => t.alias + t.depth)).toEqual(["a0", "ua1", "u2", "m3", "ae1", "ev2", "et3", "te2", "t1", "ss0"]);
  });
});

describe("select columns", () => {
  it("are all removable and movable when Actionable is off", () => {
    expect(fixedCols(newState())).toEqual([]);
    const s = { ...newState(), cols: ["u.email"] }; expect(selectList(s)).toEqual(["u.email"]);
  });
  it("an empty select gives SELECT * and a note", () => {
    const r = buildSql({ ...newState(), cols: [] }); expect(r.sql.startsWith("SELECT *\nFROM users u")).toBe(true); expect(r.notes.join(" ")).toMatch(/SELECT \*/);
  });
  it("any order you set is kept", () => {
    expect(selectList({ ...newState(), cols: ["u.email", "u.username", "e.endpointname"] })).toEqual(["u.email", "u.username", "e.endpointname"]);
  });
});

describe("Actionable analytics", () => {
  it("puts username, acctKey, the action, then the root name first and locks them", () => {
    const s = setActionable(newState("accounts"), true);
    expect(s.cols).toEqual([]); expect(fixedCols(s)).toEqual(["u.username", "a.name"]);
    expect(selectList({ ...s, cols: ["a.status"] })).toEqual(["u.username", "a.accountkey AS acctKey", "'Update Account' AS Default_Action_For_Analytics", "a.name", "a.status"]);
  });
  it("from users the username is the only locked column", () => {
    const s = setActionable(newState(), true); expect(lockedCols(s)).toEqual(["u.username"]); expect(selectList(s)).toEqual(["u.username", "a.accountkey AS acctKey", "'Update Account' AS Default_Action_For_Analytics"]);
  });
  it("from endpoints it needs accounts and locks the endpoint name", () => {
    expect(setActionable(newState("endpoints"), true).actionable).toBe(false);
    const s = setActionable(setTable(newState("endpoints"), "a", true).state, true);
    expect(selectList(s)).toEqual(["a.accountkey AS acctKey", "'Update Account' AS Default_Action_For_Analytics", "e.endpointname"]);
  });
  it("turning it off keeps the locked columns as ordinary ones", () => {
    const off = setActionable(setActionable(newState("accounts"), true), false); expect(off.actionable).toBe(false); expect(off.cols).toEqual(["u.username", "a.name"]);
  });
  it("uses the chosen action", () => {
    const s = { ...setActionable(newState(), true), action: "Disable Account" }; expect(sql(s)).toContain("'Disable Account' AS Default_Action_For_Analytics");
  });
});

describe("reading SQL back", () => {
  it("round-trips every example", () => {
    for (const e of EXAMPLES) { const a = sql(e.state), b = sql(parseSql(a)); expect(b).toBe(a); }
  });
  it("round-trips actionable queries from each start", () => {
    for (const from of ["users", "accounts"]) { const s = setActionable({ ...newState(from), cols: ["a.status"] }, true); s.cols = ["a.status"]; const a = sql(s), p = parseSql(a); expect(p.actionable).toBe(true); expect(sql(p)).toBe(a); }
    const e = setActionable(setTable(newState("endpoints"), "a", true).state, true); expect(sql(parseSql(sql(e)))).toBe(sql(e));
  });
  it("reads SELECT * as no columns", () => {
    expect(parseSql("SELECT * FROM users u").cols).toEqual([]);
  });
  it("a hand-written query keeps its own column order, with no username forced", () => {
    const p = parseSql("SELECT e.endpointname, u.email FROM users u INNER JOIN user_accounts ua ON ua.userkey = u.userkey INNER JOIN accounts a ON a.accountkey = ua.accountkey INNER JOIN endpoints e ON e.endpointkey = a.endpointkey");
    expect(p.cols).toEqual(["e.endpointname", "u.email"]);
  });
  it("reads FROM endpoints e", () => {
    const p = parseSql("SELECT e.endpointname FROM endpoints e LEFT JOIN accounts a ON a.endpointkey = e.endpointkey WHERE a.accountkey IS NULL"); expect(p.from).toBe("endpoints"); expect(p.tables).toEqual({ a: "LEFT" }); expect(p.conds[0].op).toBe("isnull");
  });
  it("says what it can't read", () => {
    expect(() => parseSql("SELECT x FROM foo f")).toThrow(/doesn't look like/);
    expect(() => parseSql("SELECT u.nope FROM users u")).toThrow(/Can't read this column/);
    expect(() => parseSql("SELECT e.endpointname FROM users u")).toThrow(/isn't joined/);
  });
});

describe("schema", () => {
  it("knows the endpoints name column", () => { expect(colInfo("e.endpointname").t).toBe("t"); });
});

describe("sort, limit and count", () => {
  it("writes ORDER BY and LIMIT", () => {
    const s = { ...newState(), order: [{ col: "u.enddate", dir: "DESC" }, { col: "u.username", dir: "ASC" }], limit: "50" };
    expect(sql(s)).toMatch(/\nORDER BY u\.enddate DESC, u\.username ASC\nLIMIT 50$/);
  });
  it("leaves out a bad limit and a sort on a table that isn't joined", () => {
    const r = buildSql({ ...newState(), limit: "abc", order: [{ col: "ev.risk", dir: "ASC" }, { col: "", dir: "ASC" }] });
    expect(r.sql).not.toMatch(/ORDER BY|LIMIT/); expect(r.notes.join(" ")).toMatch(/Limit must be/); expect(r.notes.join(" ")).toMatch(/Sort 1 is left out/); expect(r.notes.join(" ")).toMatch(/Sort 2 is left out/);
  });
  it("counts rows grouped by the selected columns", () => {
    const s = { ...newState("accounts"), tables: { e: "INNER" }, cols: ["e.endpointname"], count: true, order: [{ col: "total", dir: "DESC" }] };
    expect(sql(s)).toBe("SELECT e.endpointname, COUNT(*) AS total\nFROM accounts a\nINNER JOIN endpoints e ON e.endpointkey = a.endpointkey\nGROUP BY e.endpointname\nORDER BY total DESC");
    expect(sql({ ...s, cols: [], order: [] })).toContain("SELECT COUNT(*) AS total");
  });
  it("Count rows and Actionable analytics turn each other off; Distinct is ignored when counting", () => {
    const a = setActionable(newState("accounts"), true); expect(setCount(a, true).actionable).toBe(false); expect(setActionable(setCount(newState(), true), true).count).toBe(false);
    expect(sql({ ...newState(), count: true, distinct: true })).not.toContain("DISTINCT");
  });
  it("with Count or Distinct you can only sort by a selected column", () => {
    expect(buildSql({ ...newState(), count: true, order: [{ col: "u.email", dir: "ASC" }] }).notes.join(" ")).toMatch(/only sort by a selected column/);
  });
  it("round-trips sort, limit and count", () => {
    for (const s of [{ ...newState(), order: [{ col: "u.enddate", dir: "DESC" }], limit: "20" }, { ...newState("accounts"), tables: { e: "INNER" }, cols: ["e.endpointname"], count: true, order: [{ col: "total", dir: "ASC" }] }, { ...newState(), count: true, cols: [] }]) {
      const a = sql(s), p = parseSql(a); expect(sql(p)).toBe(a);
    }
    expect(() => parseSql("SELECT u.username FROM users u GROUP BY u.username")).toThrow(/GROUP BY is only understood/);
    expect(() => parseSql("SELECT u.username, COUNT(*) AS total FROM users u")).toThrow(/must list the selected columns/);
  });
});

describe("blank and date-range conditions", () => {
  it("writes and reads them back", () => {
    const conds = [newCond({ col: "u.email", op: "isblank" }), newCond({ col: "u.title", op: "notblank" }), newCond({ col: "u.enddate", op: "nextdays", days: "30" }), newCond({ col: "a.lastlogondate", op: "lastdays", days: "90" })];
    const s = { ...newState(), tables: { ua: "INNER", a: "INNER", e: "INNER" }, conds }, a = sql(s);
    expect(a).toContain("(u.email IS NULL OR u.email = '')"); expect(a).toContain("(u.title IS NOT NULL AND u.title <> '')");
    expect(a).toContain("(DATE(u.enddate) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY))"); expect(a).toContain("(DATE(a.lastlogondate) BETWEEN DATE_SUB(CURDATE(), INTERVAL 90 DAY) AND CURDATE())");
    const p = parseSql(a); expect(p.conds.map((c) => c.op)).toEqual(["isblank", "notblank", "nextdays", "lastdays"]); expect(sql(p)).toBe(a);
  });
  it("mixes with OR groups and checks the days", () => {
    const s = { ...newState(), conds: [newCond({ col: "u.email", op: "isblank" }), newCond({ col: "u.enddate", op: "nextdays", days: "7", join: "OR" })] }, a = sql(s); expect(sql(parseSql(a))).toBe(a);
    expect(buildSql({ ...newState(), conds: [newCond({ col: "u.enddate", op: "nextdays", days: "x" })] }).problems[0].text).toMatch(/whole number/);
  });
});

describe("count distinct", () => {
  it("writes COUNT(DISTINCT col) and reads it back", () => {
    const s = { ...newState("accounts"), tables: { ua: "INNER", u: "INNER", e: "INNER" }, cols: ["e.endpointname"], count: true, countOf: "u.username", order: [{ col: "total", dir: "DESC" }] }, a = sql(s);
    expect(a).toContain("SELECT e.endpointname, COUNT(DISTINCT u.username) AS total"); const p = parseSql(a); expect(p.countOf).toBe("u.username"); expect(sql(p)).toBe(a);
  });
  it("falls back to COUNT(*) for a column that isn't joined, and clears when counting stops", () => {
    const r = buildSql({ ...newState("endpoints"), count: true, cols: ["e.endpointname"], countOf: "u.username" }); expect(r.sql).toContain("COUNT(*) AS total"); expect(r.notes.join(" ")).toMatch(/Count distinct u\.username is left out/);
    expect(setCount({ ...newState(), count: true, countOf: "u.username" }, false).countOf).toBe("");
    expect(setTable({ ...newState(), count: true, countOf: "a.name" }, "a", false).state.countOf).toBe("");
  });
});

describe("arstasks", () => {
  it("joins twice, LEFT by default, and brings the tables it hangs off", () => {
    const u = setTable(newState(), "t", true).state; expect(u.tables.t).toBe("LEFT");
    const a = sql({ ...newState("accounts"), tables: { e: "INNER", t: "LEFT" }, cols: ["a.name", "t.status"] });
    expect(a).toContain("LEFT JOIN arstasks t ON t.taskkey = a.arsTask");
    const e = setTable(newState("accounts"), "te", true).state; expect(e.tables.ae).toBe("INNER"); expect(e.tables.te).toBe("LEFT");
    expect(sql(e)).toContain("LEFT JOIN arstasks te ON te.taskkey = ae.arsTask");
    expect(sql(e).indexOf("JOIN account_entitlements1 ae")).toBeLessThan(sql(e).indexOf("JOIN arstasks te"));
  });
  it("removing the parent removes the task join and its columns and conditions", () => {
    const s = { ...setTable(newState("accounts"), "te", true).state, cols: ["a.name", "te.status"], conds: [newCond({ col: "te.status", op: "eq", val: "8" })] };
    const r = setTable(s, "ae", false); expect(r.state.tables.te).toBeUndefined(); expect(r.state.cols).toEqual(["a.name"]); expect(r.state.conds).toEqual([]);
  });
  it("round-trips, including both joins and a status condition", () => {
    const s = { ...newState("accounts"), tables: { e: "INNER", ae: "INNER", t: "LEFT", te: "INNER" }, cols: ["a.name", "t.tasktype", "te.taskdate"], conds: [newCond({ col: "t.status", op: "eq", val: "8" }), newCond({ col: "te.startdate", op: "lastdays", days: "7" })] };
    const a = sql(s), p = parseSql(a); expect(p.tables).toEqual(s.tables); expect(sql(p)).toBe(a);
    for (const e of EXAMPLES) { const x = sql(e.state); expect(sql(parseSql(x))).toBe(x); }
  });
  it("has the columns and the code lists", () => {
    expect(colInfo("t.taskkey").t).toBe("n"); expect(colInfo("te.upadteuser").t).toBe("t"); expect(colInfo("t.taskdate").t).toBe("d");
    expect(colInfo("t.status").note).toMatch(/8 error/); expect(colInfo("a.status").note).not.toMatch(/error/);
    expect(ENUMS["t.status"].map((x) => x[0])).toEqual([1, 3, 8]);
  });
});

describe("names, count position and Tasks", () => {
  const sql = (s) => buildSql(s).sql;
  it("names a column with AS and reads it back", () => {
    const s = { ...newState(), cols: ["u.username", "u.email"], aliases: { "u.username": "login" } };
    expect(sql(s)).toContain("SELECT u.username AS login, u.email");
    const p = parseSql(sql(s)); expect(p.aliases).toEqual({ "u.username": "login" }); expect(sql(p)).toBe(sql(s));
  });
  it("keeps the automatic clash name out of the saved names", () => {
    const s = { ...newState(), tables: { ...newState().tables, m: "LEFT" }, cols: ["u.username", "m.username"] };
    expect(sql(s)).toContain("m.username AS m_username"); expect(parseSql(sql(s)).aliases).toEqual({});
  });
  it("ignores a bad name with a note", () => {
    const r = buildSql({ ...newState(), aliases: { "u.username": "bad name" } }); expect(r.sql).toContain("SELECT u.username\n"); expect(r.notes.join(" ")).toMatch(/letters, digits/);
    expect(validName("ok_1")).toBe(true); expect(validName("1no")).toBe(false);
  });
  it("names the count, puts it first and sorts by it", () => {
    const s = { ...newState(), count: true, countAs: "n", countFirst: true, order: [{ col: "total", dir: "DESC" }] };
    expect(sql(s)).toContain("SELECT COUNT(*) AS n, u.username"); expect(sql(s)).toContain("ORDER BY n DESC"); expect(countName(s)).toBe("n");
    const p = parseSql(sql(s)); expect(p.countFirst).toBe(true); expect(p.countAs).toBe("n"); expect(p.order).toEqual([{ col: "total", dir: "DESC" }]); expect(sql(p)).toBe(sql(s));
    expect(sql({ ...s, countFirst: false, countAs: "" })).toContain("u.username, COUNT(*) AS total");
  });
  it("starts from tasks", () => {
    const t = setFrom(newState(), "tasks").state; expect(sql(t)).toBe("SELECT t.taskkey, t.tasktype, t.status\nFROM arstasks t");
    const j = setTable(setTable(t, "u", true).state, "e", true).state;
    expect(j.tables).toEqual({ u: "LEFT", a: "LEFT", e: "INNER" }); expect(sql(j)).toContain("LEFT JOIN users u ON u.userkey = t.userkey"); expect(sql(j)).toContain("LEFT JOIN accounts a ON a.accountkey = t.accountkey");
    expect(orderOf(t)).not.toContain("te"); const p = parseSql(sql(j)); expect(p.from).toBe("tasks"); expect(sql(p)).toBe(sql(j));
    expect(setFrom(j, "users").state.from).toBe("users");
  });
});

