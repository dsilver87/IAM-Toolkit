// Saviynt Analytics (Data Analyzer) SQL builder: the tables and columns on offer, the SQL they make, and a reader for that SQL.
// Tables and columns come from Saviynt's "Fields and Descriptions of Key Tables"; the join keys are the ones in a working base query.
// Column types: t text, n number, d date or datetime, b bit (0 or 1).

const T = (names, type) => names.split(" ").map((n) => ({ n, t: type }));
const CP = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => ({ n: "customproperty" + (from + i), t: "t" }));
// Hints shown next to a column: by "alias.column" first, then by column name.
const TASK_STATUS = "1 open, 3 completed, 8 error", TASK_TYPE = "1 add access, 2 remove access, 12 update account";
const NOTES = { "t.status": TASK_STATUS, "te.status": TASK_STATUS, "t.tasktype": TASK_TYPE, "te.tasktype": TASK_TYPE, statuskey: "1 active, 0 inactive", location: "may hold > as &gt; as well", enddate: "user's end date", validthrough: "end of the account link", manager: "user key of the manager" };

const USER_COLS = [
  ...T("userkey statuskey jobID manager secondaryManager jobID failedTries owneronTerminate userSourceKey customer updateuser vendorManager riskscore taskCreatedforTerminate", "n"),
  ...T("username city comments companyname costcenter country createdBy departmentNumber departmentname displayname doNotDisturbDelegate email employeeType employeeclass employeeid entity firstname jobCode jobDescription job_function jobcodedesc lastname leaveStatus location locationdesc locationnumber middlename orgunitid owner phonenumber preferedFirstName region regioncode secondaryPhone secondaryEmail siteid state street title userSource ruleAction systemUserName", "t"),
  ...T("createdate enddate lastsyncdate savUpdateDate startdate termDate updatedate lastPasswordUpdateDate", "d"),
  ...T("accountExpired accountLocked passwordExpired enabled localAuthEnabled", "b"),
  ...CP(1, 65),
].filter((c, i, a) => a.findIndex((x) => x.n === c.n) === i);

// The arstasks table (Saviynt's task queue). Joined twice: once for the task that created an account, once for the task that granted an entitlement.
const ARS_COLS = [
  ...T("taskkey accountkey assignedfromrole entitlement_valuekey ownertype ownerkey parenttask provisioningtries requestaccesskey requestkey requestedby status tasktype userkey", "n"),
  ...T("accountname assignedfromroles assignedfromrule comments endpoint externalconnection provisioningcomments provisioningmetadata requestruletaskcreated savconattrs securitysystem source sourceid ticketid trail upadteuser updateaccounttaskcreated", "t"),
  ...T("enddate startdate taskdate updatedate", "d"),
];
// Columns that hold a code: the value box becomes a drop-down for equals and does not equal.
export const ENUMS = {
  "t.status": [[1, "open"], [3, "completed"], [8, "error"]], "te.status": [[1, "open"], [3, "completed"], [8, "error"]],
  "t.tasktype": [[1, "add access"], [2, "remove access"], [12, "update account"]], "te.tasktype": [[1, "add access"], [2, "remove access"], [12, "update account"]],
};
export const SCHEMA = {
  u: { table: "users", cols: USER_COLS },
  ua: { table: "user_accounts", cols: [...T("userkey accountkey referenced_accountkey saviyntConnectJobId", "n"), ...T("validfrom validthrough saviyntConnectUpdateDate", "d")] },
  a: { table: "accounts", cols: [...T("accountkey endpointkey applicensetype arsTask incorrectlogons jobid savlicensetype systemid userlock", "n"), ...T("accountID accountclass accounttype comments creator description displayName name passwordchangestatus privileged referenced_accountName status totalusage updateUser usergroup", "t"), ...T("createdon lastlogondate lastpasswordchange passwordlockdate updatedate", "d"), ...T("orphan", "b"), ...CP(1, 60)] },
  e: { table: "endpoints", cols: [...T("endpointkey securitysystemkey parentEndpointkey defaultLicense status ownerkey ownerType requestowner requestownertype orderindex createdBy", "n"), ...T("endpointname displayName description workflow applicationUrl createdFrom primaryAccountType", "t"), ...T("createDate updateDate", "d"), ...CP(1, 45)] },
  ae: { table: "account_entitlements1", cols: [...T("accountkey entitlement_valuekey assignedFromRole arsTask jobId", "n"), ...T("access assignedFromRoles assignedFromRule jrmRules updateuser", "t"), ...T("startdate enddate lastusedenddate updatedate", "d"), ...T("assignedFromCompRole assignedfromchild", "b")] },
  ev: { table: "entitlement_values", cols: [...T("entitlement_valuekey entitlementtypekey status risk level roletype confidentiality priviliged soxcritical syscritical", "n"), ...T("entitlement_value entitlementID description access entclass module program schemaname", "t"), ...T("updatedate lastScanDate", "d"), ...T("orphan sodflag", "b")] },
  et: { table: "entitlement_types", cols: [...T("entitlementtypekey endpointkey priority", "n"), ...T("entitlementname entitlementdescription module", "t"), ...T("certifiable recon", "b"), ...CP(1, 40)] },
  ss: { table: "securitysystems", cols: [...T("systemkey status", "n"), ...T("systemname displayName hostname port provisioningcomments", "t"), ...T("createDate", "d"), ...T("automatedProvisioning defaultSystem reconApplication", "b")] },
  t: { table: "arstasks", cols: ARS_COLS },
  te: { table: "arstasks", cols: ARS_COLS },
  m: { table: "users", cols: USER_COLS.filter((c) => !/^customproperty/.test(c.n)) },
};
// How each table joins in. needs: the table it hangs off. The root table is the one the query starts from: u (users), a (accounts) or e (endpoints).
const JOINS_U = {
  ua: { on: "ua.userkey = u.userkey", needs: ["u"] }, a: { on: "a.accountkey = ua.accountkey", needs: ["ua"] }, e: { on: "e.endpointkey = a.endpointkey", needs: ["a"] },
  ae: { on: "ae.accountkey = a.accountkey", needs: ["a"] }, ev: { on: "ev.entitlement_valuekey = ae.entitlement_valuekey", needs: ["ae"] }, et: { on: "et.entitlementtypekey = ev.entitlementtypekey", needs: ["ev"] },
  ss: { on: "ss.systemkey = e.securitysystemkey", needs: ["e"] }, m: { on: "m.userkey = u.manager", needs: ["u"], always: "LEFT" },
  t: { on: "t.taskkey = a.arsTask", needs: ["a"], def: "LEFT" }, te: { on: "te.taskkey = ae.arsTask", needs: ["ae"], def: "LEFT" },   // def: how the join starts out (a task may not exist)
};
const JOINS_A = { ...JOINS_U, ua: { on: "ua.accountkey = a.accountkey", needs: ["a"] }, u: { on: "u.userkey = ua.userkey", needs: ["ua"] } }; delete JOINS_A.a;
const JOINS_E = { ...JOINS_U, a: { on: "a.endpointkey = e.endpointkey", needs: ["e"] }, ua: { on: "ua.accountkey = a.accountkey", needs: ["a"] }, u: { on: "u.userkey = ua.userkey", needs: ["ua"] } }; delete JOINS_E.e;
// From tasks: the user and the account come straight off the task (LEFT, as a task may have neither); the rest hang off the account as before. The entitlement task (te) is the same table as the root, so it is not offered.
const JOINS_T = { ...JOINS_U, u: { on: "u.userkey = t.userkey", needs: ["t"], def: "LEFT" }, a: { on: "a.accountkey = t.accountkey", needs: ["t"], def: "LEFT" } }; for (const k of ["ua", "t", "te"]) delete JOINS_T[k];
export const FROMS = [["users", "Users"], ["accounts", "Accounts"], ["endpoints", "Endpoints"], ["tasks", "Tasks"]];
const ROOTS = { users: "u", accounts: "a", endpoints: "e", tasks: "t" };
export const rootOf = (s) => ROOTS[s.from] || "u";
export const joinsOf = (s) => (s.from === "accounts" ? JOINS_A : s.from === "endpoints" ? JOINS_E : s.from === "tasks" ? JOINS_T : JOINS_U);
// The order the joins are written in (each table after the one it hangs off).
export const orderOf = (s) => (s.from === "tasks" ? ["u", "a", "e", "ae", "ev", "et", "ss", "m"] : s.from === "accounts" ? ["ua", "u", "e", "ae", "ev", "et", "ss", "m", "t", "te"] : s.from === "endpoints" ? ["a", "ua", "u", "ae", "ev", "et", "ss", "m", "t", "te"] : ["ua", "a", "e", "ae", "ev", "et", "ss", "m", "t", "te"]);
export const ORDER = orderOf({});
export const JOINS = JOINS_U;
export const TABLE_LABELS = { u: "users u", ua: "user_accounts ua", a: "accounts a", e: "endpoints e", ae: "account_entitlements1 ae", ev: "entitlement_values ev", et: "entitlement_types et", ss: "securitysystems ss", m: "users m (manager)", t: "arstasks t (account task)", te: "arstasks te (entitlement task)" };
export const ACTIONS = ["Update Account", "Disable Account", "Enable Account", "Remove Account", "Create Account"];
// The column that names the root table's rows when there is no username to do it.
export const ROOT_NAME = { a: "a.name", e: "e.endpointname" };

// The tables as a tree (depth first, for showing): each table with how deep it hangs under the root.
export function treeOf(s) {
  const J = joinsOf(s), order = orderOf(s), out = [];
  const walk = (parent, depth) => { for (const a of order) if (J[a].needs[0] === parent) { out.push({ alias: a, depth, parent, always: J[a].always || null }); walk(a, depth + 1); } };
  walk(rootOf(s), 0); return out;
}

// from: where the query starts ("users", "accounts", "endpoints" or "tasks"). tables: the joined tables and how each joins ("INNER" or "LEFT"); the root table is always there.
// The default for users is your base query; from accounts, users are joined LEFT so accounts with no user still show; from endpoints nothing else is joined.
export const defaultTables = (from) => (from === "tasks" ? {} : from === "accounts" ? { ua: "LEFT", u: "LEFT", e: "INNER" } : from === "endpoints" ? {} : { ua: "INNER", a: "INNER", e: "INNER" });
export const defaultCols = (from) => (from === "tasks" ? ["t.taskkey", "t.tasktype", "t.status"] : from === "accounts" ? ["u.username", "a.name"] : from === "endpoints" ? ["e.endpointname"] : ["u.username"]);
export const newState = (from = "users") => ({ from, tables: defaultTables(from), cols: defaultCols(from), actionable: false, action: "Update Account", distinct: false, count: false, countOf: "", countAs: "", countFirst: false, aliases: {}, order: [], limit: "", conds: [] });
export const tablesOn = (s) => [rootOf(s), ...orderOf(s).filter((a) => s.tables[a])];
export const hasAccounts = (s) => s.from === "accounts" || !!s.tables.a;
const dependents = (s, a) => orderOf(s).filter((x) => joinsOf(s)[x].needs.includes(a)).flatMap((x) => [x, ...dependents(s, x)]);
function prune(next) { // drop columns and conditions from tables that are no longer in the query; returns how many
  const on = new Set(tablesOn(next)), n = next.cols.length + next.conds.length, keep = (k) => on.has(String(k).split(".")[0]);
  next.cols = next.cols.filter(keep); next.conds = next.conds.filter((c) => keep(c.col)); next.order = (next.order || []).filter((o) => o.col === "total" || keep(o.col)); if (next.countOf && !keep(next.countOf)) next.countOf = ""; for (const k of Object.keys(next.aliases || {})) if (!next.cols.includes(k)) delete next.aliases[k]; return n - next.cols.length - next.conds.length;
}
// The columns Actionable analytics puts first, in this order (with the acctKey and action columns after the username): the username when users are in the query, then the root's name column.
export const lockedCols = (s) => [...(tablesOn(s).includes("u") ? ["u.username"] : []), ...(ROOT_NAME[rootOf(s)] ? [ROOT_NAME[rootOf(s)]] : [])];
// The columns that can't be removed or moved right now: only while Actionable analytics is on (and there are accounts to act on).
export const fixedCols = (s) => (s.actionable && hasAccounts(s) ? lockedCols(s) : []);
// Turns Actionable on or off. On, the locked columns come from the rule; off, they stay in the select as ordinary columns.
export function setActionable(s, on) {
  const next = structuredClone(s), lock = lockedCols(next); if (on) next.count = false;
  if (on && hasAccounts(next)) { next.actionable = true; next.cols = next.cols.filter((k) => !lock.includes(k)); }
  else { if (next.actionable && hasAccounts(next)) next.cols = [...lock.filter((k) => !next.cols.includes(k)), ...next.cols]; next.actionable = false; }
  return next;
}
// Turns Count rows on or off: on, the query groups by the selected columns and counts the rows in each group (Actionable analytics and Distinct don't apply).
export function setCount(s, on) {
  let next = s.actionable ? setActionable(s, false) : structuredClone(s);
  next.count = !!on; if (on) next.distinct = false; else { next.order = (next.order || []).filter((o) => o.col !== "total"); next.countOf = ""; }
  return next;
}
// Turns a table on (with the tables it hangs off) or off (with the tables that hang off it). Columns and conditions of a table that goes are dropped.
// Returns { state, removed: number of columns and conditions dropped }.
export function setTable(s, alias, on, join) {
  const next = structuredClone(s), J = joinsOf(s), root = rootOf(s);
  if (on) { const need = (a) => { if (a === root) return; need(J[a].needs[0]); if (!next.tables[a]) next.tables[a] = J[a].always || (a === alias && join) || J[a].def || "INNER"; }; need(alias); if (join && next.tables[alias]) next.tables[alias] = J[alias].always || join; return { state: next, removed: 0 }; }
  for (const a of [alias, ...dependents(s, alias)]) delete next.tables[a];
  const r = prune(next); if (next.actionable && !hasAccounts(next)) next.actionable = false;
  return { state: next, removed: r };
}
// Starts the query from users, accounts or endpoints. The tables go back to that start's defaults; the optional ones (entitlements, security systems, manager) stay if they still fit.
export function setFrom(s, from) {
  if (s.from === from) return { state: s, removed: 0 };
  const next = structuredClone(s); next.from = from; next.tables = defaultTables(from);
  for (const a of orderOf(next)) if (["ae", "ev", "et", "ss", "m", "t", "te"].includes(a) && s.tables[a] && !next.tables[a] && joinsOf(next)[a].needs.every((n) => n === rootOf(next) || next.tables[n])) next.tables[a] = s.tables[a];
  if (!hasAccounts(next)) next.actionable = false;
  const removed = prune(next);
  if (!next.cols.length) next.cols = defaultCols(from);
  return { state: next, removed };
}
export const colInfo = (key) => { const [a, n] = String(key).split("."); const c = SCHEMA[a] && SCHEMA[a].cols.find((x) => x.n.toLowerCase() === String(n).toLowerCase()); return c ? { alias: a, ...c, note: NOTES[a + "." + c.n.toLowerCase()] || NOTES[c.n] || "" } : null; };
export const allColumns = (s) => tablesOn(s).flatMap((a) => SCHEMA[a].cols.map((c) => a + "." + c.n));

export const OPS = {
  t: [["eq", "equals"], ["ne", "does not equal"], ["contains", "contains"], ["notcontains", "does not contain"], ["starts", "starts with"], ["ends", "ends with"], ["in", "is one of (comma list)"], ["notin", "is not one of"], ["isnull", "is empty (NULL)"], ["notnull", "is not empty"], ["isblank", "is empty or blank"], ["notblank", "is not empty or blank"]],
  n: [["eq", "equals"], ["ne", "does not equal"], ["lt", "is less than"], ["gt", "is greater than"], ["lte", "is at most"], ["gte", "is at least"], ["in", "is one of (comma list)"], ["notin", "is not one of"], ["isnull", "is empty (NULL)"], ["notnull", "is not empty"]],
  d: [["lt", "is before"], ["gt", "is after"], ["lte", "is on or before"], ["gte", "is on or after"], ["on", "is on"], ["nextdays", "is in the next N days"], ["lastdays", "was in the last N days"], ["isnull", "is empty (NULL)"], ["notnull", "is not empty"]],
  b: [["true", "is true (1)"], ["false", "is false (0)"], ["isnull", "is empty (NULL)"]],
};
export const DATE_MODES = [["today", "Today"], ["daysFrom", "N days from today"], ["daysAgo", "N days ago"], ["date", "A specific date"]];
export const newCond = (o = {}) => ({ join: "AND", col: "", op: "eq", val: "", mode: "today", days: "30", ...o });
export const defaultOp = (type) => OPS[type][0][0];

const q = (v) => "'" + String(v).replace(/'/g, "''") + "'";
const isNum = (v) => /^-?\d+(\.\d+)?$/.test(String(v).trim());
const items = (v) => String(v).split(",").map((x) => x.trim()).filter((x) => x !== "");
const SYMBOL = { eq: "=", ne: "<>", lt: "<", gt: ">", lte: "<=", gte: ">=" };

function dateExpr(c) {
  const days = String(c.days).trim();
  if (c.mode === "today") return { sql: "CURDATE()" };
  if (c.mode === "daysFrom" || c.mode === "daysAgo") return /^\d{1,5}$/.test(days) ? { sql: `DATE_${c.mode === "daysFrom" ? "ADD" : "SUB"}(CURDATE(), INTERVAL ${days} DAY)` } : { err: "Enter a whole number of days." };
  const v = String(c.val).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? { sql: q(v) } : { err: "Enter the date as yyyy-mm-dd." };
}
// One condition as SQL, or { err }.
export function condSql(c) {
  const info = colInfo(c.col); if (!info) return { err: c.col ? "Unknown column " + c.col : "Choose a column." };
  const col = c.col, t = info.t, op = c.op;
  if (op === "isnull") return { sql: `${col} IS NULL` };
  if (op === "notnull") return { sql: `${col} IS NOT NULL` };
  if (op === "isblank") return { sql: `(${col} IS NULL OR ${col} = '')` };
  if (op === "notblank") return { sql: `(${col} IS NOT NULL AND ${col} <> '')` };
  if (op === "nextdays" || op === "lastdays") {
    const days = String(c.days).trim(); if (!/^\d{1,5}$/.test(days)) return { err: "Enter a whole number of days." };
    return { sql: op === "nextdays" ? `(DATE(${col}) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ${days} DAY))` : `(DATE(${col}) BETWEEN DATE_SUB(CURDATE(), INTERVAL ${days} DAY) AND CURDATE())` };
  }
  if (t === "b") return op === "true" ? { sql: `${col} = 1` } : op === "false" ? { sql: `${col} = 0` } : { err: "Choose true or false." };
  if (t === "d") {
    const d = dateExpr(c); if (d.err) return d;
    return op === "on" ? { sql: `DATE(${col}) = ${d.sql}` } : SYMBOL[op] ? { sql: `${col} ${SYMBOL[op]} ${d.sql}` } : { err: "Choose how to compare the date." };
  }
  const v = String(c.val);
  if (op === "in" || op === "notin") { const l = items(v); if (!l.length) return { err: "Enter at least one value." }; if (t === "n" && !l.every(isNum)) return { err: "These must all be numbers." }; return { sql: `${col} ${op === "notin" ? "NOT IN" : "IN"} (${l.map((x) => (t === "n" ? x : q(x))).join(", ")})` }; }
  if (v.trim() === "" && t === "n") return { err: "Enter a number." };
  if (t === "n") return isNum(v) && SYMBOL[op] ? { sql: `${col} ${SYMBOL[op]} ${v.trim()}` } : { err: "Enter a number." };
  if (op === "contains") return { sql: `${col} LIKE ${q("%" + v + "%")}` };
  if (op === "notcontains") return { sql: `${col} NOT LIKE ${q("%" + v + "%")}` };
  if (op === "starts") return { sql: `${col} LIKE ${q(v + "%")}` };
  if (op === "ends") return { sql: `${col} LIKE ${q("%" + v)}` };
  return SYMBOL[op] ? { sql: `${col} ${SYMBOL[op]} ${q(v)}` } : { err: "Choose how to compare." };
}

// SELECT list, in the order you arranged it. With Actionable analytics on, the username comes first, then a.accountkey AS acctKey and the default action, then the root's name column
// (a.name or e.endpointname); those can't be moved. A clashing column name gets an alias (m_username). Nothing selected gives SELECT *.
// A name you gave a column or the count (AS name); only letters, digits and _ , not starting with a digit.
export const validName = (v) => /^[A-Za-z_]\w{0,62}$/.test(String(v || "").trim());
export const countName = (s) => (validName(s.countAs) ? String(s.countAs).trim() : "total");
export function selectList(s) {
  const out = [], seen = new Set(), al = s.aliases || {};
  const add = (k, custom) => { const [a, n] = k.split("."), low = n.toLowerCase(), mine = custom && validName(al[k]) ? al[k].trim() : ""; if (mine) { out.push(`${k} AS ${mine}`); seen.add(mine.toLowerCase()); } else { out.push(seen.has(low) ? `${k} AS ${a}_${n}` : k); seen.add(low); } };
  const lock = fixedCols(s);
  if (lock.length) {
    if (lock.includes("u.username")) add("u.username");
    out.push("a.accountkey AS acctKey", `${q(s.action || "Update Account")} AS Default_Action_For_Analytics`);
    for (const k of lock) if (k !== "u.username") add(k);
  }
  for (const k of s.cols.filter((k) => !lock.includes(k))) add(k, true);
  return out;
}
export function buildSql(s) {
  const on = new Set(tablesOn(s)), problems = [], notes = [], list = selectList(s);
  const count = !!s.count; let countExpr = "COUNT(*)";
  if (count && s.countOf) { const ci = colInfo(s.countOf); if (ci && on.has(ci.alias)) countExpr = `COUNT(DISTINCT ${ci.alias}.${ci.n})`; else notes.push(`Count distinct ${s.countOf} is left out: it isn't a column of the joined tables, so the rows are counted.`); }
  const cn = countName(s); if (String(s.countAs || "").trim() && !validName(s.countAs)) notes.push("The count name can only use letters, digits and _ (not starting with a digit), so it is called total.");
  for (const [k, v] of Object.entries(s.aliases || {})) if (s.cols.includes(k) && String(v).trim() && !validName(v)) notes.push(`The name ${v} for ${k} can only use letters, digits and _ (not starting with a digit), so it is left out.`);
  if (count) { if (s.countFirst) list.unshift(`${countExpr} AS ${cn}`); else list.push(`${countExpr} AS ${cn}`); }
  const lines = [`SELECT ${s.distinct && !count ? "DISTINCT " : ""}${list.length ? list.join(", ") : "*"}`, `FROM ${SCHEMA[rootOf(s)].table} ${rootOf(s)}`];
  if (!list.length) notes.push("No columns are selected, so every column of every joined table is returned (SELECT *). Add the columns you want.");
  const J = joinsOf(s);
  for (const a of orderOf(s)) if (on.has(a)) lines.push(`${J[a].always || s.tables[a]} JOIN ${SCHEMA[a].table} ${a} ON ${J[a].on}`);
  const parts = [];
  s.conds.forEach((c, i) => { const r = condSql(c); if (r.err) problems.push({ i, text: r.err }); else parts.push({ join: i === 0 ? "AND" : c.join === "OR" ? "OR" : "AND", sql: r.sql }); });
  const runs = []; parts.forEach((p, i) => { if (i === 0 || p.join === "OR") runs.push([p.sql]); else runs[runs.length - 1].push(p.sql); });
  if (runs.length === 1) lines.push("WHERE " + runs[0].join("\n  AND "));
  else if (runs.length > 1) lines.push("WHERE " + runs.map((r) => (r.length > 1 ? `(${r.join(" AND ")})` : r[0])).join("\n   OR "));
  if (count && s.cols.length) lines.push("GROUP BY " + s.cols.join(", "));
  const okCols = new Set([...s.cols, ...fixedCols(s)]), ord = [];
  (s.order || []).forEach((o, i) => {
    const dir = o.dir === "DESC" ? "DESC" : "ASC";
    if (!o.col) { notes.push(`Sort ${i + 1} is left out: choose a column.`); return; }
    if (o.col === "total") { if (count) ord.push(`${cn} ${dir}`); else notes.push(`Sort ${i + 1} is left out: the count is only there when Count rows is on.`); return; }
    const info = colInfo(o.col); if (!info || !on.has(info.alias)) { notes.push(`Sort ${i + 1} is left out: ${o.col} isn't a column of the joined tables.`); return; }
    if ((count || s.distinct) && !okCols.has(info.alias + "." + info.n)) { notes.push(`Sort ${i + 1} is left out: with ${count ? "Count rows" : "Distinct"} you can only sort by a selected column.`); return; }
    ord.push(`${info.alias}.${info.n} ${dir}`);
  });
  if (ord.length) lines.push("ORDER BY " + ord.join(", "));
  const lim = String(s.limit || "").trim();
  if (lim) { if (/^\d{1,7}$/.test(lim) && +lim > 0) lines.push("LIMIT " + +lim); else notes.push("Limit must be a whole number above 0, so it is left out."); }
  const left = new Set(orderOf(s).filter((a) => on.has(a) && (J[a].always || s.tables[a]) === "LEFT"));
  const filtered = [...new Set(s.conds.filter((c) => !["isnull", "isblank"].includes(c.op) && colInfo(c.col) && left.has(colInfo(c.col).alias)).map((c) => colInfo(c.col).alias))];
  if (filtered.length) notes.push(`A condition on ${filtered.join(", ")} (other than "is empty") removes the rows that have no match, so a LEFT JOIN there works like an INNER JOIN. Use "is empty" on a key column to find the rows with no match.`);
  if (s.actionable && !hasAccounts(s)) notes.push("Actionable analytics needs the accounts table, so it is left out.");
  if (count && !s.cols.length) notes.push("No columns are selected, so this counts every row. Add the columns to group by.");
  if (s.tables.ae && !s.distinct && !count) notes.push("Entitlements give one row per entitlement. Turn on Distinct if you only want each user once.");
  if (s.conds.some((c) => c.col === "u.location" && ["eq", "ne", "in", "notin"].includes(c.op))) notes.push("Saviynt may store > as &gt; in location, so a location match can miss rows. Add the &gt; form as well.");
  return { sql: lines.join("\n"), problems, notes };
}

// ---- reading SQL back (the builder's own output, plus tidy hand-written queries of the same shape) ----
// Splits a string at top level (outside quotes and brackets) on a word such as AND / OR.
function splitTop(str, word) {
  const out = []; let depth = 0, quote = false, last = 0, between = false; const re = new RegExp("^\\s" + word + "\\s", "i");
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote) { if (ch === "'") { if (str[i + 1] === "'") i++; else quote = false; } continue; }
    if (ch === "'") quote = true; else if (ch === "(") depth++; else if (ch === ")") depth--;
    else if (depth === 0 && /\s/.test(ch)) { if (/^\sBETWEEN\s/i.test(str.slice(i, i + 9))) between = true; const m = re.exec(str.slice(i, i + word.length + 2)); if (m && word === "AND" && between) { between = false; continue; } if (m) { out.push(str.slice(last, i)); last = i + m[0].length; i = last - 1; } }
  }
  out.push(str.slice(last)); return out.map((x) => x.trim());
}
const unq = (v) => v.replace(/^'|'$/g, "").replace(/''/g, "'");
const stripOuter = (x) => { if (!/^\(.*\)$/s.test(x)) return x; let d = 0, qt = false; for (let i = 0; i < x.length; i++) { const ch = x[i]; if (qt) { if (ch === "'") { if (x[i + 1] === "'") i++; else qt = false; } continue; } if (ch === "'") qt = true; else if (ch === "(") d++; else if (ch === ")") { d--; if (d === 0 && i < x.length - 1) return x; } } return x.slice(1, -1).trim(); };
const SYMOP = { "=": "eq", "<>": "ne", "!=": "ne", "<": "lt", ">": "gt", "<=": "lte", ">=": "gte" };

function parseCond(text) {
  let m, x = text.trim();
  const find = (k) => { const i = colInfo(k); if (!i) throw new Error("Unknown column " + k + " in: " + text); return i; };
  if ((m = /^DATE\((\w+\.\w+)\)\s+BETWEEN\s+CURDATE\(\)\s+AND\s+DATE_ADD\(CURDATE\(\),\s*INTERVAL\s+(\d+)\s+DAY\)$/i.exec(x))) { find(m[1]); return { col: m[1], op: "nextdays", days: m[2] }; }
  if ((m = /^DATE\((\w+\.\w+)\)\s+BETWEEN\s+DATE_SUB\(CURDATE\(\),\s*INTERVAL\s+(\d+)\s+DAY\)\s+AND\s+CURDATE\(\)$/i.exec(x))) { find(m[1]); return { col: m[1], op: "lastdays", days: m[2] }; }
  if ((m = /^(\w+\.\w+)\s+IS\s+NULL\s+OR\s+\1\s*=\s*''$/i.exec(x))) { find(m[1]); return { col: m[1], op: "isblank" }; }
  if ((m = /^(\w+\.\w+)\s+IS\s+NOT\s+NULL\s+AND\s+\1\s*<>\s*''$/i.exec(x))) { find(m[1]); return { col: m[1], op: "notblank" }; }
  if ((m = /^DATE\((\w+\.\w+)\)\s*=\s*(.+)$/i.exec(x))) { find(m[1]); return { col: m[1], op: "on", ...dateVal(m[2], text) }; }
  if ((m = /^(\w+\.\w+)\s+IS\s+(NOT\s+)?NULL$/i.exec(x))) { find(m[1]); return { col: m[1], op: m[2] ? "notnull" : "isnull" }; }
  if ((m = /^(\w+\.\w+)\s+(NOT\s+)?IN\s*\((.*)\)$/is.exec(x))) { const i = find(m[1]); const vals = splitTop(m[3].replace(/,(?=(?:[^']*'[^']*')*[^']*$)/g, " AND "), "AND").map((v) => (i.t === "n" ? v : unq(v))); return { col: m[1], op: m[2] ? "notin" : "in", val: vals.join(", ") }; }
  if ((m = /^(\w+\.\w+)\s+(NOT\s+)?LIKE\s+('(?:[^']|'')*')$/i.exec(x))) {
    find(m[1]); const v = unq(m[3]), neg = !!m[2], a = v.startsWith("%"), b = v.endsWith("%") && v.length > 1;
    if (a && b) return { col: m[1], op: neg ? "notcontains" : "contains", val: v.slice(1, -1) };
    if (!neg && b) return { col: m[1], op: "starts", val: v.slice(0, -1) };
    if (!neg && a) return { col: m[1], op: "ends", val: v.slice(1) };
    throw new Error("Can't read this LIKE condition: " + text);
  }
  if ((m = /^(\w+\.\w+)\s*(<=|>=|<>|!=|=|<|>)\s*(.+)$/.exec(x))) {
    const i = find(m[1]), op = SYMOP[m[2]], v = m[3].trim();
    if (i.t === "b") { if (op === "eq" && (v === "1" || v === "0")) return { col: m[1], op: v === "1" ? "true" : "false" }; throw new Error("Can't read this condition: " + text); }
    if (i.t === "d") return { col: m[1], op, ...dateVal(v, text) };
    if (i.t === "n") { if (!isNum(v)) throw new Error("Expected a number in: " + text); return { col: m[1], op, val: v }; }
    if (!/^'(?:[^']|'')*'$/.test(v)) throw new Error("Expected a quoted value in: " + text);
    if (op !== "eq" && op !== "ne") throw new Error("Can't read this text comparison: " + text);
    return { col: m[1], op, val: unq(v) };
  }
  throw new Error("Can't read this condition: " + text);
}
function dateVal(v, text) {
  let m; v = v.trim();
  if (/^CURDATE\(\)$/i.test(v)) return { mode: "today" };
  if ((m = /^DATE_(ADD|SUB)\(CURDATE\(\),\s*INTERVAL\s+(\d+)\s+DAY\)$/i.exec(v))) return { mode: m[1].toUpperCase() === "ADD" ? "daysFrom" : "daysAgo", days: m[2] };
  if ((m = /^'(\d{4}-\d{2}-\d{2})'$/.exec(v))) return { mode: "date", val: m[1] };
  throw new Error("Can't read this date in: " + text);
}

// Reads SQL into builder state, or throws an Error saying which part it couldn't read.
export function parseSql(text) {
  let src = String(text).replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim().replace(/;$/, ""), mm, limit = "", orderTxt = "", groupTxt = "";
  if ((mm = /\s+LIMIT\s+(\d+)$/i.exec(src))) { limit = mm[1]; src = src.slice(0, mm.index); }
  if ((mm = /\s+ORDER\s+BY\s+([\w.]+(?:\s+(?:ASC|DESC))?(?:\s*,\s*[\w.]+(?:\s+(?:ASC|DESC))?)*)$/i.exec(src))) { orderTxt = mm[1]; src = src.slice(0, mm.index); }
  if ((mm = /\s+GROUP\s+BY\s+([\w.]+(?:\s*,\s*[\w.]+)*)$/i.exec(src))) { groupTxt = mm[1]; src = src.slice(0, mm.index); }
  const m = /^SELECT\s+(DISTINCT\s+)?(.+?)\s+FROM\s+(users\s+u|accounts\s+a|endpoints\s+e|arstasks\s+t)\b(.*?)(?:\s+WHERE\s+(.+))?$/i.exec(src);
  if (!m) throw new Error("This doesn't look like a SELECT ... FROM users u (or accounts a, endpoints e, or arstasks t) ... query.");
  const s = newState(/^accounts/i.test(m[3]) ? "accounts" : /^endpoints/i.test(m[3]) ? "endpoints" : /^arstasks/i.test(m[3]) ? "tasks" : "users"); s.distinct = !!m[1]; s.cols = [];
  const J = joinsOf(s), root = rootOf(s);
  const joinRe = /(INNER|LEFT)\s+JOIN\s+(\w+)\s+(\w+)\s+ON\s+(\w+\.\w+\s*=\s*\w+\.\w+)/gi; let j; const have = new Set([root]); s.tables = {};
  while ((j = joinRe.exec(m[4]))) {
    const al = j[3], def = J[al];
    if (!def || SCHEMA[al].table.toLowerCase() !== j[2].toLowerCase() || def.on.replace(/\s/g, "") !== j[4].replace(/\s/g, "")) throw new Error(`Can't read this join: ${j[0]}. Only the joins this builder offers are understood.`);
    if (!def.needs.every((n) => have.has(n))) throw new Error(`${j[2]} ${al} is joined before ${def.needs.join(", ")}, which it hangs off.`);
    have.add(al); s.tables[al] = j[1].toUpperCase();
  }
  if (m[4].replace(joinRe, "").trim()) throw new Error("Can't read this part of the FROM clause: " + m[4].replace(joinRe, "").trim());
  // select list: * (nothing chosen), or columns; Actionable analytics is recognised by acctKey and the default action right after the username (or first, with no users joined)
  const parts = m[2].trim() === "*" ? [] : splitTop(m[2].replace(/,(?=(?:[^']*'[^']*')*[^']*$)/g, " AND "), "AND");
  let counting = false, countOf = ""; const COUNT_RE = /^COUNT\((?:\*|DISTINCT\s+\w+\.\w+)\)\s+AS\s+([A-Za-z_]\w*)$/i;
  if (parts.length && COUNT_RE.test(parts[parts.length - 1])) { counting = true; s.countFirst = false; }
  else if (parts.length && COUNT_RE.test(parts[0])) { counting = true; s.countFirst = true; }
  if (counting) { const cp = parts.splice(s.countFirst ? 0 : parts.length - 1, 1)[0], dm = /DISTINCT\s+(\w+\.\w+)/i.exec(cp), cn = COUNT_RE.exec(cp)[1]; countOf = dm ? dm[1] : ""; s.countAs = cn.toLowerCase() === "total" ? "" : cn; }
  const hasU = have.has("u"); let i = 0; const seen = new Set();
  const actAt = hasU ? 1 : 0;
  if (/^a\.accountkey\s+AS\s+acctKey$/i.test(parts[actAt] || "") && /^'(?:[^']|'')*'\s+AS\s+Default_Action_For_Analytics$/i.test(parts[actAt + 1] || "") && (!hasU || /^u\.username$/i.test(parts[0]))) {
    if (!have.has("a") && s.from !== "accounts") throw new Error("Actionable columns need the accounts table joined.");
    if (counting) throw new Error("Count rows can't be combined with the Actionable analytics columns.");
    s.actionable = true; s.action = unq(/^('(?:[^']|'')*')/.exec(parts[actAt + 1])[1]); i = actAt + 2;
    const rn = ROOT_NAME[root]; if (rn && (parts[i] || "").toLowerCase() === rn) i++;
    for (const k of lockedCols(s)) seen.add(k.split(".")[1].toLowerCase());
  }
  for (const k of s.actionable ? parts.slice(i) : parts) {
    const c = /^(\w+\.\w+)(?:\s+AS\s+(\w+))?$/i.exec(k); if (!c || !colInfo(c[1])) throw new Error("Can't read this column: " + k);
    const info = colInfo(c[1]); if (!have.has(info.alias)) throw new Error(c[1] + " is from a table that isn't joined.");
    const key = info.alias + "." + info.n, auto = seen.has(info.n.toLowerCase()) ? `${info.alias}_${info.n}` : info.n;
    if (c[2] && c[2].toLowerCase() !== auto.toLowerCase()) { if (!validName(c[2])) throw new Error("Can't read this name: " + c[2]); s.aliases[key] = c[2]; }
    seen.add((s.aliases[key] || auto).toLowerCase());
    s.cols.push(key);
  }
  if (s.actionable) { const lock = lockedCols(s); s.cols = s.cols.filter((k) => !lock.includes(k)); }
  const norm = (k) => { const c = colInfo(k); if (!c) throw new Error("Can't read this column: " + k); if (!have.has(c.alias)) throw new Error(k + " is from a table that isn't joined."); return c.alias + "." + c.n; };
  s.count = counting; if (countOf) s.countOf = norm(countOf);
  if (groupTxt && !counting) throw new Error("GROUP BY is only understood together with COUNT(*) AS total (or COUNT(DISTINCT column) AS total).");
  if (counting && JSON.stringify(groupTxt ? groupTxt.split(",").map((x) => norm(x.trim())) : []) !== JSON.stringify(s.cols)) throw new Error("With COUNT(*) the GROUP BY must list the selected columns, in the same order.");
  if (orderTxt) s.order = orderTxt.split(",").map((x) => { const [c, d] = x.trim().split(/\s+/); if (counting && c.toLowerCase() === (s.countAs || "total").toLowerCase()) { return { col: "total", dir: /^desc$/i.test(d || "") ? "DESC" : "ASC" }; } return { col: norm(c), dir: /^desc$/i.test(d || "") ? "DESC" : "ASC" }; });
  s.limit = limit ? String(+limit) : "";
  if (m[5]) {
    const runs = splitTop(m[5], "OR");
    runs.forEach((r, ri) => { const ands = splitTop(runs.length > 1 ? stripOuter(r) : r, "AND"); ands.forEach((a, ai) => { const c = parseCond(stripOuter(a)); const info = colInfo(c.col); if (!have.has(info.alias)) throw new Error(c.col + " is from a table that isn't joined."); s.conds.push(newCond({ ...c, col: info.alias + "." + info.n, join: ri > 0 && ai === 0 ? "OR" : "AND" })); }); });
  }
  return s;
}

// Built-in starting points for the side panel. Each is a name plus a builder state.
// cols in an example are the ones after the default ones (the username, or the name of the root)
const ex = (name, o) => ({ name, state: { ...newState(o.from), ...o, cols: o.actionable ? o.cols : [...defaultCols(o.from || "users"), ...o.cols] } });
export const EXAMPLES = [
  ex("Active users past their end date", { cols: ["u.employeeType", "u.enddate"], conds: [newCond({ col: "u.statuskey", op: "eq", val: "1" }), newCond({ col: "u.enddate", op: "lt", mode: "today" })] }),
  ex("Vendors ending in the next 30 days", { cols: ["u.enddate"], conds: [newCond({ col: "u.employeeType", op: "eq", val: "Vendor" }), newCond({ col: "u.enddate", op: "gte", mode: "today" }), newCond({ col: "u.enddate", op: "lte", mode: "daysFrom", days: "30" })] }),
  ex("Users with no account on any endpoint", { tables: { ua: "LEFT", a: "LEFT", e: "LEFT" }, cols: ["u.employeeType", "u.startdate"], conds: [newCond({ col: "u.statuskey", op: "eq", val: "1" }), newCond({ col: "a.accountkey", op: "isnull" })] }),
  ex("Accounts on one endpoint, ready to act on", { from: "accounts", actionable: true, cols: ["a.status", "e.endpointname"], conds: [newCond({ col: "e.endpointname", op: "eq", val: "Corporate AD" })] }),
  ex("Accounts not used for 90 days", { from: "accounts", cols: ["a.lastlogondate", "e.endpointname"], conds: [newCond({ col: "a.lastlogondate", op: "lt", mode: "daysAgo", days: "90" })] }),
  ex("Accounts with no user", { from: "accounts", cols: ["a.status", "e.endpointname", "a.createdon"], conds: [newCond({ col: "u.userkey", op: "isnull" })] }),
  ex("Endpoints with no accounts", { from: "endpoints", tables: { a: "LEFT" }, cols: ["e.status"], conds: [newCond({ col: "a.accountkey", op: "isnull" })] }),
  { name: "Accounts per endpoint", state: { ...newState("accounts"), tables: { e: "INNER" }, cols: ["e.endpointname"], count: true, order: [{ col: "total", dir: "DESC" }] } },
  ex("Newest 50 accounts", { from: "accounts", cols: ["a.createdon", "e.endpointname"], order: [{ col: "a.createdon", dir: "DESC" }], limit: "50" }),
  ex("Accounts with a task in error", { from: "accounts", tables: { ua: "LEFT", u: "LEFT", e: "INNER", t: "INNER" }, cols: ["e.endpointname", "t.tasktype", "t.taskdate"], conds: [newCond({ col: "t.status", op: "eq", val: "8" })] }),
  ex("Tasks in error, with the user and endpoint", { from: "tasks", tables: { u: "LEFT", a: "LEFT", e: "LEFT" }, cols: ["u.username", "e.endpointname", "t.taskdate"], conds: [newCond({ col: "t.status", op: "eq", val: "8" })] }),
  ex("Orphan accounts", { from: "accounts", cols: ["e.endpointname"], conds: [newCond({ col: "a.orphan", op: "true" })] }),
];
