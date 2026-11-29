export const BASE_ATTRIBUTES = [
  "city","comments","companyname","costcenter","country","createdate",
  "departmentname","departmentNumber","displayname","email","employeeclass","employeeid",
  "employeeType","enddate","entity","firstname","job_function","jobCode",
  "jobcodedesc","jobDescription","lastname","lastsyncdate","locale","location",
  "locationdesc","locationnumber","manager","middlename","orgunitid","owner",
  "phonenumber","preferedFirstName","region","regioncode","siteid","startdate",
  "state","statuskey","street","systemUserName","title","username",
];
export const CUSTOM_PROPS = Array.from({ length: 65 }, (_, i) => `customproperty${i + 1}`);
export const ENCRYPTED_PROPS = Array.from({ length: 5 }, (_, i) => `encryptedCp${i + 1}`);
export const HASHED_PROPS = Array.from({ length: 5 }, (_, i) => `hashedCp${i + 1}`);
export const SAVIYNT_ATTRIBUTES = [...BASE_ATTRIBUTES, ...CUSTOM_PROPS, ...ENCRYPTED_PROPS, ...HASHED_PROPS];
export const SAVIYNT_DATE_ATTRS = new Set(["startdate", "enddate", "lastsyncdate", "createdate"]);
export function saviyntAttrType(attr) {
  return SAVIYNT_DATE_ATTRS.has(attr) ? "date" : "string";
}

export const OPERATORS = [
  { id: "isupdated", label: "has been updated (isupdated)", types: ["string", "date"] },
  { id: "eq", label: "equals (=)", types: ["string", "date"] },
  { id: "neq", label: "not equals (!=)", types: ["string", "date"] },
  { id: "isnull", label: "is null", types: ["string", "date"] },
  { id: "isnotnull", label: "is not null", types: ["string", "date"] },
  { id: "like", label: "contains (like)", types: ["string"] },
  { id: "notlike", label: "does not contain (not like)", types: ["string"] },
  { id: "in", label: "in (comma list)", types: ["string"] },
  { id: "notin", label: "not in (comma list)", types: ["string"] },
  { id: "datelt", label: "date is before", types: ["date"] },
  { id: "dategt", label: "date is after", types: ["date"] },
  { id: "datelte", label: "date is on/before", types: ["date"] },
  { id: "dategte", label: "date is on/after", types: ["date"] },
];
export function operatorsForSaviyntAttr(attr) {
  const type = saviyntAttrType(attr);
  return OPERATORS.filter((o) => o.types.includes(type));
}
export const NEEDS_VALUE = new Set(["eq","neq","like","notlike","in","notin","datelt","dategt","datelte","dategte"]);
export const DATE_OPS = new Set(["datelt","dategt","datelte","dategte"]);

export const DATE_MODES = [
  { id: "today", label: "Today" },
  { id: "daysFrom", label: "N days from today" },
  { id: "daysAgo", label: "N days ago" },
  { id: "specific", label: "Specific date" },
  { id: "custom", label: "Custom expression" },
];

export function dateValueFor(row) {
  switch (row.dateMode) {
    case "today": return "curdate()";
    case "daysFrom": return `adddate(curdate(), ${row.dateDays || 0})`;
    case "daysAgo": return `adddate(curdate(), -${row.dateDays || 0})`;
    case "specific": return row.dateValue ? `'${row.dateValue}'` : "curdate()";
    case "custom": return (row.value || "").trim() || "curdate()";
    default: return "curdate()";
  }
}

export function buildCondition(row) {
  const attr = `a.${row.attr}`;
  const v = (row.value ?? "").trim();
  switch (row.op) {
    case "isupdated": return `##${attr} isupdated##`;
    case "eq": return `${attr} = '${v}'`;
    case "neq": return `${attr} != '${v}'`;
    case "isnull": return `${attr} is null`;
    case "isnotnull": return `${attr} is not null`;
    case "like": return `${attr} like '%${v}%'`;
    case "notlike": return `${attr} not like '%${v}%'`;
    case "in": return `${attr} in (${v.split(",").map((x) => `'${x.trim()}'`).join(",")})`;
    case "notin": return `${attr} not in (${v.split(",").map((x) => `'${x.trim()}'`).join(",")})`;
    case "datelt": return `date(${attr}) < ${dateValueFor(row)}`;
    case "dategt": return `date(${attr}) > ${dateValueFor(row)}`;
    case "datelte": return `date(${attr}) <= ${dateValueFor(row)}`;
    case "dategte": return `date(${attr}) >= ${dateValueFor(row)}`;
    default: return "";
  }
}

export let ruleRowId = 0;
export function newRuleRow(overrides = {}) {
  ruleRowId += 1;
  return { id: ruleRowId, attr: SAVIYNT_ATTRIBUTES[0], op: "isupdated", value: "", joiner: "AND", groupOpen: 0, groupClose: 0, dateMode: "today", dateDays: 7, dateValue: "", ...overrides };
}

// ---- reverse-parse an existing Saviynt Advance Config string back into rows ----
// This matches the FULL shape of each supported condition (including its
// own internal parens, e.g. an `in (...)` list) — see parseAssembledConditions
// in ruleAssembly.js for why that matters more than just finding "a." markers.
export const SAVIYNT_ATOM_RE = new RegExp(
  [
    "##a\\.\\w+\\s+isupdated##",
    "a\\.\\w+\\s*!=\\s*'[^']*'",
    "a\\.\\w+\\s*=\\s*'[^']*'",
    "a\\.\\w+\\s+is\\s+not\\s+null",
    "a\\.\\w+\\s+is\\s+null",
    "a\\.\\w+\\s+not\\s+like\\s+'[^']*'",
    "a\\.\\w+\\s+like\\s+'[^']*'",
    "a\\.\\w+\\s+not\\s+in\\s*\\([^)]*\\)",
    "a\\.\\w+\\s+in\\s*\\([^)]*\\)",
    "date\\(a\\.\\w+\\)\\s*(?:<=|>=|<|>)\\s*(?:curdate\\(\\)|adddate\\(curdate\\(\\),\\s*-?\\d+\\)|'[^']*'|[\\w.]+)",
  ].join("|"),
  "gi"
);

export function parseSaviyntAtom(text) {
  let m;
  if ((m = text.match(/^##a\.([\w]+)\s+isupdated##$/i))) return { attr: m[1], op: "isupdated", value: "" };
  if ((m = text.match(/^a\.([\w]+)\s*=\s*'([^']*)'$/))) return { attr: m[1], op: "eq", value: m[2] };
  if ((m = text.match(/^a\.([\w]+)\s*!=\s*'([^']*)'$/))) return { attr: m[1], op: "neq", value: m[2] };
  if ((m = text.match(/^a\.([\w]+)\s+is\s+not\s+null$/i))) return { attr: m[1], op: "isnotnull", value: "" };
  if ((m = text.match(/^a\.([\w]+)\s+is\s+null$/i))) return { attr: m[1], op: "isnull", value: "" };
  if ((m = text.match(/^a\.([\w]+)\s+not\s+like\s+'%(.*)%'$/i))) return { attr: m[1], op: "notlike", value: m[2] };
  if ((m = text.match(/^a\.([\w]+)\s+like\s+'%(.*)%'$/i))) return { attr: m[1], op: "like", value: m[2] };
  if ((m = text.match(/^a\.([\w]+)\s+not\s+in\s*\(([^)]*)\)$/i))) {
    const vals = m[2].split(",").map((s) => s.trim().replace(/^'(.*)'$/, "$1")).join(",");
    return { attr: m[1], op: "notin", value: vals };
  }
  if ((m = text.match(/^a\.([\w]+)\s+in\s*\(([^)]*)\)$/i))) {
    const vals = m[2].split(",").map((s) => s.trim().replace(/^'(.*)'$/, "$1")).join(",");
    return { attr: m[1], op: "in", value: vals };
  }
  if ((m = text.match(/^date\(a\.([\w]+)\)\s*(<=|>=|<|>)\s*(.+)$/i))) {
    const opMap = { "<": "datelt", ">": "dategt", "<=": "datelte", ">=": "dategte" };
    const op = opMap[m[2]];
    const rhs = m[3].trim();
    let dateFields = { dateMode: "custom", value: rhs, dateDays: 7, dateValue: "" };
    let mm;
    if (/^curdate\(\)$/i.test(rhs)) dateFields = { dateMode: "today", value: "", dateDays: 7, dateValue: "" };
    else if ((mm = rhs.match(/^adddate\(curdate\(\),\s*(-?\d+)\)$/i))) {
      const n = parseInt(mm[1], 10);
      dateFields = n < 0 ? { dateMode: "daysAgo", dateDays: Math.abs(n), value: "", dateValue: "" } : { dateMode: "daysFrom", dateDays: n, value: "", dateValue: "" };
    } else if ((mm = rhs.match(/^'(\d{4}-\d{2}-\d{2})'$/))) {
      dateFields = { dateMode: "specific", dateValue: mm[1], dateDays: 7, value: "" };
    }
    return { attr: m[1], op, ...dateFields };
  }
  throw new Error(`Could not parse condition: "${text}"`);
}


// Saviynt: only `isupdated` conditions need their own parens; everything else
// is emitted bare (explicit grouping comes from the bracket steppers).
export const saviyntNeedsWrap = (row) => row.op === "isupdated";
export const saviyntImplicitWrap = (conditionText) => (/^##/.test(conditionText) ? 1 : 0);

// ---- import the text Saviynt's own GUI rule builder produces ----
// e.g. "( Users.username is updated OR Users.email is updated ) AND ( Users.employeeType =Student ) AND"
// Unlike Advance Config, values are unquoted and every attribute is prefixed "Users.".
export function isSaviyntGuiRule(text) {
  return /\bUsers\.\w+/i.test(text) && !/##a\.|\ba\.\w+\s*(=|!=|like|not|in\b|is\b)/i.test(text);
}

const GUI_OPS = [
  ["is not null", "isnotnull"], ["is null", "isnull"], ["is updated", "isupdated"], ["isupdated", "isupdated"],
  ["not like", "notlike"], ["not in", "notin"], ["like", "like"], ["in", "in"],
  ["!=", "neq"], ["<>", "neq"], [">=", "dategte"], ["<=", "datelte"], ["=", "eq"], [">", "dategt"], ["<", "datelt"],
];
const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, "$2");

function guiDateFields(raw) {
  const rhs = unquote(raw);
  let m;
  if (/^(curdate\(\)|today)$/i.test(rhs)) return { dateMode: "today", value: "", dateDays: 7, dateValue: "" };
  if ((m = rhs.match(/^adddate\(curdate\(\),\s*(-?\d+)\)$/i))) {
    const n = parseInt(m[1], 10);
    return n < 0 ? { dateMode: "daysAgo", dateDays: -n, value: "", dateValue: "" } : { dateMode: "daysFrom", dateDays: n, value: "", dateValue: "" };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(rhs)) return { dateMode: "specific", dateValue: rhs, dateDays: 7, value: "" };
  return { dateMode: "custom", value: raw.trim(), dateDays: 7, dateValue: "" };
}

export function parseSaviyntGuiRule(text) {
  const s = text.trim();
  const rows = [];
  let i = 0, pendingOpen = 0, joiner = null;
  const joinerAhead = (j) => /^\s+(AND|OR)\s+\(*\s*Users\./i.test(s.slice(j)) || /^\s*(AND|OR)\s*$/i.test(s.slice(j));
  while (i < s.length) {
    const rest = s.slice(i);
    let m;
    if (/^\s/.test(rest)) { i++; continue; }
    if (rest[0] === "(") { pendingOpen++; i++; continue; }
    if (rest[0] === ")") { if (rows.length) rows[rows.length - 1].groupClose++; i++; continue; }
    if ((m = rest.match(/^(AND|OR)\b/i))) { joiner = m[1].toUpperCase(); i += m[0].length; continue; }
    if (!(m = rest.match(/^Users\.(\w+)\s*/i))) throw new Error(`Couldn't read "${rest.slice(0, 30)}…" — expected Users.attribute followed by an operator.`);
    const attr = m[1];
    i += m[0].length;
    const after = s.slice(i);
    const opHit = GUI_OPS.find(([sym]) => after.toLowerCase().startsWith(sym) && (!/[a-z]$/.test(sym) || /^(\s|$)/.test(after.slice(sym.length))));
    if (!opHit) throw new Error(`Unknown operator after Users.${attr}: "${after.slice(0, 20)}…"`);
    const op = opHit[1];
    i += opHit[0].length;
    let rawValue = "";
    if (NEEDS_VALUE.has(op)) {
      let depth = 0, j = i;
      for (; j < s.length; j++) {
        const c = s[j];
        if (c === "(") depth++;
        else if (c === ")") { if (depth === 0) break; depth--; }
        else if (depth === 0 && /\s/.test(c) && joinerAhead(j)) break;
      }
      rawValue = s.slice(i, j).trim();
      i = j;
      if (rawValue === "") throw new Error(`Users.${attr} has an operator but no value.`);
    }
    const row = { attr, op, value: "", joiner: rows.length === 0 ? "AND" : (joiner || "AND"), groupOpen: pendingOpen, groupClose: 0 };
    if (DATE_OPS.has(op)) {
      if (!SAVIYNT_DATE_ATTRS.has(attr)) throw new Error(`${attr} isn't a date attribute, so it can't be used with that operator.`);
      Object.assign(row, guiDateFields(rawValue));
    } else if (op === "in" || op === "notin") {
      row.value = rawValue.replace(/^\(|\)$/g, "").split(",").map((x) => unquote(x)).join(",");
    } else if (op === "like" || op === "notlike") {
      row.value = unquote(rawValue).replace(/^%|%$/g, "");
    } else if (NEEDS_VALUE.has(op)) {
      row.value = unquote(rawValue);
    }
    rows.push(row);
    pendingOpen = 0; joiner = null;
  }
  if (rows.length === 0) throw new Error("No conditions found.");
  return rows;
}
