export const ENTRA_RULE_LIMIT = 3072;
export const ENTRA_BUILDER_EXPR_LIMIT = 5; // Entra portal rule builder max; text box supports more

export const ENTRA_ATTRIBUTES = [
  "accountEnabled","assignedPlans","city","companyName","country","department","dirSyncEnabled","displayName",
  "employeeHireDate","employeeId","facsimileTelephoneNumber","givenName","jobTitle","mail","mailNickName","memberOf",
  "mobile","objectId","onPremisesDistinguishedName","onPremisesSecurityIdentifier","otherMails",
  "passwordPolicies","physicalDeliveryOfficeName","postalCode","preferredLanguage","proxyAddresses",
  "sipProxyAddress","state","streetAddress","surname","telephoneNumber","usageLocation","userPrincipalName",
  "userType",
  ...Array.from({ length: 15 }, (_, i) => `extensionAttribute${i + 1}`),
];

// Device attributes (Microsoft's "Rules for devices" table). Device rules can only be entered in the portal's text box.
export const DEVICE_ATTRIBUTES = [
  "accountEnabled","deviceCategory","deviceId","deviceManagementAppId","deviceManufacturer","deviceModel","deviceOSType",
  "deviceOSVersion","deviceOwnership","devicePhysicalIds","deviceTrustType","displayName","enrollmentProfileName",
  "isRooted","managementType","memberOf","objectId","profileType","systemLabels",
  ...Array.from({ length: 15 }, (_, i) => `extensionAttribute${i + 1}`),
];
// Allowed values Microsoft documents for some device attributes (shown as the value placeholder).
export const DEVICE_VALUE_HINTS = {
  deviceOwnership: "Company, Personal or Unknown", deviceTrustType: "AzureAD, ServerAD or Workplace", managementType: "MDM",
  deviceOSType: "Windows, iPhone, iPad, AndroidForWork …", deviceOSVersion: "e.g. 10.0.1", deviceId: "Entra device ID (GUID)", objectId: "object ID (GUID)",
  deviceManagementAppId: "0000000a-0000-0000-c000-000000000000 = Intune", enrollmentProfileName: "e.g. DEP iPhones", profileType: "e.g. RegisteredDevice",
  systemLabels: "e.g. M365Managed", devicePhysicalIds: "e.g. [ZTDId] or [OrderID]:179887111881",
};

// types: string / boolean / date for plain attributes; collection = otherMails & proxyAddresses (use -any/-all with _),
// memberOf = group membership rule, plans = assignedPlans.
export const ENTRA_OPERATORS = [
  { id: "eq", symbol: "-eq", label: "equals (-eq)", types: ["string", "boolean", "date", "collection", "plans"] },
  { id: "ne", symbol: "-ne", label: "not equals (-ne)", types: ["string", "boolean", "date", "collection"] },
  { id: "contains", symbol: "-contains", label: "contains (-contains)", types: ["string", "collection"] },
  { id: "notContains", symbol: "-notContains", label: "does not contain (-notContains)", types: ["string", "collection"] },
  { id: "startsWith", symbol: "-startsWith", label: "starts with (-startsWith)", types: ["string", "collection"] },
  { id: "notStartsWith", symbol: "-notStartsWith", label: "does not start with (-notStartsWith)", types: ["string", "collection"] },
  { id: "endsWith", symbol: "-endsWith", label: "ends with (-endsWith)", types: ["string", "collection"] },
  { id: "notEndsWith", symbol: "-notEndsWith", label: "does not end with (-notEndsWith)", types: ["string", "collection"] },
  { id: "match", symbol: "-match", label: "matches regex (-match)", types: ["string", "collection"] },
  { id: "notMatch", symbol: "-notMatch", label: "does not match regex (-notMatch)", types: ["string", "collection"] },
  { id: "in", symbol: "-in", label: "in list (-in)", types: ["string", "memberOf"] },
  { id: "notIn", symbol: "-notIn", label: "not in list (-notIn)", types: ["string", "memberOf"] },
  { id: "le", symbol: "-le", label: "on/before (-le, date attrs)", types: ["date"] },
  { id: "ge", symbol: "-ge", label: "on/after (-ge, date attrs)", types: ["date"] },
];
export const LIST_OPS = new Set(["in", "notIn"]);
export const ENTRA_BOOLEAN_ATTRS = new Set(["accountEnabled", "dirSyncEnabled", "isRooted"]);
export const ENTRA_DATE_ATTRS = new Set(["employeeHireDate"]);
export const ENTRA_COLLECTION_ATTRS = new Set(["otherMails", "proxyAddresses", "devicePhysicalIds"]);
const inSet = (set, attr) => set.has(attr) || [...set].some((x) => x.toLowerCase() === String(attr).toLowerCase());
export function entraAttrType(attr) {
  if (inSet(ENTRA_BOOLEAN_ATTRS, attr)) return "boolean";
  if (inSet(ENTRA_DATE_ATTRS, attr)) return "date";
  if (inSet(ENTRA_COLLECTION_ATTRS, attr)) return "collection";
  if (attr === "memberOf") return "memberOf";
  if (attr === "assignedPlans") return "plans";
  return "string";
}
export function operatorsForEntraAttr(attr) {
  const type = entraAttrType(attr);
  return ENTRA_OPERATORS.filter((o) => o.types.includes(type));
}

// Entra string escaping (per Microsoft's docs): a double quote inside a string is escaped with a backtick,
// and a single quote is written twice.
export const escapeEntraString = (v) => String(v ?? "").replace(/"/g, "`\"").replace(/'/g, "''");
export const unescapeEntraString = (v) => String(v ?? "").replace(/`"/g, '"').replace(/''/g, "'");
const q = (v) => `"${escapeEntraString(v)}"`;

export function formatEntraValue(row) {
  const v = (row.value ?? "").trim();
  if (LIST_OPS.has(row.op)) {
    const items = v.split(",").map((x) => x.trim()).filter(Boolean).map(q);
    return `[${items.join(",")}]`;
  }
  if (row.valueType === "bool") return row.value === "false" ? "false" : "true";
  if (row.valueType === "number") return v || "0";
  if (row.valueType === "null") return "null"; // unquoted: a quoted "null" would be the literal text
  return q(v);
}

// employeeHireDate: a fixed date (typed yyyy-mm-dd, written as a UTC timestamp) or system.now plus a number of days.
// Microsoft's examples quote the value for -eq and leave it bare for -le/-ge.
export function formatEntraDate(row) {
  if (row.valueType === "now") { const d = Math.max(0, parseInt(row.value, 10) || 0); return d ? `system.now -plus p${d}d` : "system.now"; }
  const v = (row.value ?? "").trim(), iso = /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00Z` : v;
  return row.op === "le" || row.op === "ge" ? iso : `"${iso}"`;
}

export function buildEntraCondition(r, obj = "user") {
  const P = obj === "device" ? "device" : "user";
  const sym = ENTRA_OPERATORS.find((o) => o.id === r.op)?.symbol ?? "-eq", t = entraAttrType(r.attr), quant = r.quant === "all" ? "all" : "any";
  let c;
  if (t === "collection") c = `${P}.${r.attr} -${quant} (_ ${sym} ${q((r.value ?? "").trim())})`;
  else if (t === "memberOf") c = `${P}.memberOf -${quant} (group.objectId ${sym} [${(r.value ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => `'${x.replace(/'/g, "''")}'`).join(",")}])`;
  else if (t === "plans") c = `${P}.assignedPlans -${quant} (assignedPlan.${r.planBy === "service" ? "service" : "servicePlanId"} -eq ${q((r.value ?? "").trim())}${(r.planStatus ?? "").trim() ? ` -and assignedPlan.capabilityStatus -eq ${q(r.planStatus.trim())}` : ""})`;
  else if (t === "date") c = `${P}.${r.attr} ${sym} ${formatEntraDate(r)}`;
  else c = `${P}.${r.attr} ${sym} ${formatEntraValue(r)}`;
  return r.negate ? `-not (${c})` : c;
}
// A negated row is written as "-not (…)", which carries its own parentheses; every other row gets one wrapping pair.
export const entraNeedsWrap = (r) => !r.negate;
export const entraImplicitWrap = (conditionText) => (/^-not\b/i.test(conditionText) ? 0 : 1);

export let entraRowId = 0;
export function newEntraRow(overrides = {}) {
  entraRowId += 1;
  const defaultAttr = ENTRA_ATTRIBUTES[0];
  const defaultValueType = entraAttrType(defaultAttr) === "boolean" ? "bool" : "string";
  return { id: entraRowId, attr: defaultAttr, op: "eq", value: "", valueType: defaultValueType, joiner: "-and", groupOpen: 0, groupClose: 0, negate: false, quant: "any", planBy: "servicePlanId", planStatus: "", ...overrides };
}

// ---- reverse-parse an existing Entra dynamic-group rule string back into rows ----
// Matches the FULL shape of each supported expression, same reasoning as
// SAVIYNT_ATOM_RE in saviyntRule.js.
const STR = '"(?:`.|[^"`])*"';
const STR_OPS = "contains|notContains|startsWith|notStartsWith|endsWith|notEndsWith|match|notMatch";
const NOW = "system\\.now(?:\\s+-plus\\s+[pP]\\d+[dD])?";
const ISO = "\\d{4}-\\d{2}-\\d{2}T[\\d:.]+(?:Z|[+-]\\d{2}:\\d{2})";
const baseAtoms = (P) => [
  `${P}\\.[\\w.]+\\s+-(?:any|all)\\s*\\(\\s*_\\s+-(?:eq|ne|${STR_OPS})\\s+${STR}\\s*\\)`,
  `${P}\\.[\\w.]+\\s+-(?:any|all)\\s+_\\s+-(?:eq|ne|${STR_OPS})\\s+${STR}`, // Microsoft's device examples omit the parentheses
  `${P}\\.memberOf\\s+-(?:any|all)\\s*\\(\\s*group\\.objectId\\s+-(?:in|notIn)\\s*\\[[^\\]]*\\]\\s*\\)`,
  `${P}\\.assignedPlans\\s+-(?:any|all)\\s*\\(\\s*assignedPlan\\.(?:servicePlanId|service)\\s+-eq\\s+${STR}(?:\\s+-and\\s+assignedPlan\\.capabilityStatus\\s+-eq\\s+${STR})?\\s*\\)`,
  `${P}\\.[\\w.]+\\s+-(?:in|notIn)\\s*\\[[^\\]]*\\]`,
  `${P}\\.[\\w.]+\\s+-(?:eq|ne)\\s+(?:true|false|null|${ISO}|${NOW}|${STR}|-?\\d+(?:\\.\\d+)?)`,
  `${P}\\.[\\w.]+\\s+-(?:${STR_OPS})\\s+${STR}`,
  `${P}\\.[\\w.]+\\s+-(?:le|ge)\\s+(?:${ISO}|${NOW}|${STR}|-?\\d+(?:\\.\\d+)?)`,
];
export const entraAtomRe = (obj = "user") => { const BASE = baseAtoms(obj === "device" ? "device" : "user").join("|"); return new RegExp(`-not\\s*\\(\\s*(?:${BASE})\\s*\\)|${BASE}`, "gi"); };
export const ENTRA_ATOM_RE = entraAtomRe("user");

const opId = (name) => ENTRA_OPERATORS.find((o) => o.id.toLowerCase() === name.toLowerCase())?.id ?? name;
const strVal = (raw) => unescapeEntraString(raw.replace(/^"([\s\S]*)"$/, "$1"));
const listVals = (inner) => inner.split(",").map((x) => unescapeEntraString(x.trim().replace(/^(["'])([\s\S]*)\1$/, "$2"))).join(",");

export function parseEntraAtom(text, obj = "user") {
  const P = obj === "device" ? "device" : "user", canon = (a) => (obj === "device" ? DEVICE_ATTRIBUTES : ENTRA_ATTRIBUTES).find((x) => x.toLowerCase() === a.toLowerCase()) || a;
  text = text.trim();
  let m;
  if (/^-not\b/i.test(text)) return { ...parseEntraAtom(text.replace(/^-not\s*\(\s*/i, "").replace(/\s*\)$/, ""), obj), negate: true };
  if ((m = text.match(new RegExp(`^${P}\\.memberOf\\s+-(any|all)\\s*\\(\\s*group\\.objectId\\s+-(in|notIn)\\s*\\[([^\\]]*)\\]\\s*\\)$`, "i"))))
    return { attr: "memberOf", op: opId(m[2]), value: listVals(m[3]), valueType: "string", quant: m[1].toLowerCase() };
  if ((m = text.match(new RegExp(`^${P}\\.assignedPlans\\s+-(any|all)\\s*\\(\\s*assignedPlan\\.(servicePlanId|service)\\s+-eq\\s+(${STR})(?:\\s+-and\\s+assignedPlan\\.capabilityStatus\\s+-eq\\s+(${STR}))?\\s*\\)$`, "i"))))
    return { attr: "assignedPlans", op: "eq", value: strVal(m[3]), valueType: "string", quant: m[1].toLowerCase(), planBy: m[2].toLowerCase() === "service" ? "service" : "servicePlanId", planStatus: m[4] ? strVal(m[4]) : "" };
  if ((m = text.match(new RegExp(`^${P}\\.([\\w.]+)\\s+-(any|all)\\s*\\(\\s*_\\s+-(eq|ne|${STR_OPS})\\s+(${STR})\\s*\\)$`, "i")))
    || (m = text.match(new RegExp(`^${P}\\.([\\w.]+)\\s+-(any|all)\\s+_\\s+-(eq|ne|${STR_OPS})\\s+(${STR})$`, "i"))))
    return { attr: canon(m[1]), op: opId(m[3]), value: strVal(m[4]), valueType: "string", quant: m[2].toLowerCase() };
  if ((m = text.match(new RegExp(`^${P}\\.([\\w.]+)\\s+-(in|notIn)\\s*\\[([^\\]]*)\\]$`, "i"))))
    return { attr: canon(m[1]), op: opId(m[2]), value: listVals(m[3]), valueType: "string" };
  if ((m = text.match(new RegExp(`^${P}\\.([\\w.]+)\\s+-(eq|ne|contains|notContains|startsWith|notStartsWith|endsWith|notEndsWith|match|notMatch|le|ge)\\s+(.+)$`, "i")))) {
    const attr = canon(m[1]), op = opId(m[2]), raw = m[3].trim();
    let n;
    if ((n = raw.match(/^system\.now(?:\s+-plus\s+[pP](\d+)[dD])?$/i))) return { attr, op, value: n[1] || "0", valueType: "now" };
    const quoted = raw.match(/^"([\s\S]*)"$/), inner = quoted ? quoted[1] : raw;
    if (new RegExp(`^${ISO}$`).test(inner)) return { attr, op, value: inner.replace(/^(\d{4}-\d{2}-\d{2})T00:00:00Z$/, "$1"), valueType: "date" };
    if (/^(true|false)$/i.test(raw)) return { attr, op, value: raw.toLowerCase(), valueType: "bool" };
    if (/^null$/i.test(raw)) return { attr, op, value: "", valueType: "null" };
    if (quoted) return { attr, op, value: unescapeEntraString(inner), valueType: "string" };
    if (/^-?\d+(\.\d+)?$/.test(raw)) return { attr, op, value: raw, valueType: "number" };
    return { attr, op, value: raw, valueType: "string" };
  }
  throw new Error(`Could not parse expression: "${text}"`);
}
