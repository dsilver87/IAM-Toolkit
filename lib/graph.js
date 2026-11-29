export const GRAPH_ENDPOINTS = [
  { id: "users", path: "/users", properties: ["id","displayName","userPrincipalName","mail","mailNickname","accountEnabled","department","jobTitle","companyName","country","city","officeLocation","employeeId","employeeType","createdDateTime","userType","onPremisesSyncEnabled","proxyAddresses","otherMails","signInActivity"] },
  { id: "groups", path: "/groups", properties: ["id","displayName","mail","mailEnabled","mailNickname","securityEnabled","groupTypes","createdDateTime","membershipRule","membershipRuleProcessingState","visibility"] },
  { id: "servicePrincipals", path: "/servicePrincipals", properties: ["id","appId","displayName","servicePrincipalType","accountEnabled","appOwnerOrganizationId","tags","homepage","replyUrls"] },
  { id: "applications", path: "/applications", properties: ["id","appId","displayName","signInAudience","createdDateTime","publisherDomain"] },
  { id: "devices", path: "/devices", properties: ["id","deviceId","displayName","operatingSystem","operatingSystemVersion","accountEnabled","trustType","isCompliant","isManaged","approximateLastSignInDateTime"] },
  { id: "signIns", path: "/auditLogs/signIns", properties: ["id","userDisplayName","userPrincipalName","appDisplayName","ipAddress","status","createdDateTime","conditionalAccessStatus","riskLevelAggregated","clientAppUsed"] },
  { id: "custom", path: "", properties: [] },
];

export const GRAPH_FILTER_OPERATORS = [
  { id: "eq", label: "equals (eq)" },
  { id: "ne", label: "not equals (ne)" },
  { id: "gt", label: "greater than (gt)" },
  { id: "ge", label: "on/after (ge)" },
  { id: "lt", label: "less than (lt)" },
  { id: "le", label: "on/before (le)" },
  { id: "startsWith", label: "starts with" },
  { id: "endsWith", label: "ends with" },
  { id: "contains", label: "contains" },
  { id: "in", label: "in list" },
];
export const GRAPH_FUNCTION_OPS = new Set(["startsWith", "endsWith", "contains"]);
export const GRAPH_LIST_OPS = new Set(["in"]);
export const GRAPH_ADVANCED_QUERY_OPS = new Set(["contains", "endsWith", "not"]);

// ConsistencyLevel: eventual is required whenever the query uses contains()/
// endsWith(), $count, or $search — this is a fact about the query, not a
// preference, so it's always auto-detected rather than a manual toggle.
export function needsConsistencyLevelHeader(rows, count, search) {
  return rows.some((r) => GRAPH_ADVANCED_QUERY_OPS.has(r.op)) || !!count || !!(search && search.trim());
}

export function graphFormatValue(row) {
  const v = (row.value ?? "").trim();
  if (row.valueType === "bool") return row.value === "false" ? "false" : "true";
  if (row.valueType === "number") return v || "0";
  return `'${v}'`;
}

export function buildGraphCondition(row) {
  const attr = row.attr;
  if (GRAPH_LIST_OPS.has(row.op)) {
    const items = (row.value ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => `'${x}'`);
    return `${attr} in (${items.join(",")})`;
  }
  if (GRAPH_FUNCTION_OPS.has(row.op)) {
    return `${row.op}(${attr},${graphFormatValue(row)})`;
  }
  return `${attr} ${row.op} ${graphFormatValue(row)}`;
}

export let graphRowId = 0;
export function newGraphFilterRow(overrides = {}) {
  graphRowId += 1;
  return { id: graphRowId, attr: "", op: "eq", value: "", valueType: "string", joiner: "and", groupOpen: 0, groupClose: 0, ...overrides };
}


export const GRAPH_BATCH_METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"];
export const GRAPH_BATCH_LIMIT = 20;
export const GRAPH_BATCH_BODY_METHODS = ["POST", "PATCH", "PUT"];
// Suggestions for the URL box of a batch request ({id} is yours to replace).
export const GRAPH_BATCH_URLS = [
  "/users", "/users/{id}", "/users/{id}?$select=displayName,userPrincipalName,signInActivity", "/users/{id}/manager", "/users/{id}/directReports",
  "/users/{id}/memberOf", "/users/{id}/transitiveMemberOf", "/users/{id}/ownedDevices", "/users/{id}/registeredDevices", "/users/{id}/authentication/methods",
  "/users/{id}/assignedLicenses", "/users/{id}/revokeSignInSessions", "/groups", "/groups/{id}", "/groups/{id}/members", "/groups/{id}/members/$ref",
  "/groups/{id}/owners", "/devices", "/devices/{id}", "/servicePrincipals", "/servicePrincipals/{id}/appRoleAssignedTo", "/applications",
  "/auditLogs/signIns", "/auditLogs/directoryAudits", "/directoryRoles", "/me",
];

// The JSON $batch payload for the builder's rows. Requests with a blank URL are left out (ids and "after #n" are renumbered to match).
export function buildBatchPayload(rows) {
  const errs = {}, idOf = new Map(), kept = [];
  rows.forEach((r, i) => { if (String(r.url || "").trim()) { idOf.set(String(i + 1), String(kept.length + 1)); kept.push(r); } });
  const requests = kept.map((r, k) => {
    const o = { id: String(k + 1), method: r.method, url: String(r.url).trim() };
    if (GRAPH_BATCH_BODY_METHODS.includes(r.method) && String(r.body || "").trim()) {
      try { o.body = JSON.parse(r.body); o.headers = { "Content-Type": "application/json" }; } catch (e) { errs[r.id] = e.message; }
    }
    if (r.dependsOn && idOf.has(String(r.dependsOn))) o.dependsOn = [idOf.get(String(r.dependsOn))];
    return o;
  });
  return { errs, count: requests.length, json: JSON.stringify({ requests }, null, 2) };
}

export let batchRowId = 0;
export function newBatchRow(overrides = {}) {
  batchRowId += 1;
  return { id: batchRowId, method: "GET", url: "", body: "", dependsOn: "", ...overrides };
}


// ---- Load a saved request URL back into builder state ----
function splitTopLevel(s) {
  const parts = []; let cur = "", q = false, i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'") { q = !q; cur += c; i++; continue; }
    if (!q) {
      const m = /^\s+(and|or)\s+/i.exec(s.slice(i));
      if (m) { parts.push({ text: cur, joiner: parts.length ? parts[parts.length - 1].next : "and", next: m[1].toLowerCase() }); cur = ""; i += m[0].length; continue; }
    }
    cur += c; i++;
  }
  parts.push({ text: cur, joiner: parts.length ? parts[parts.length - 1].next : "and" });
  return parts;
}
const unq = (v) => v.replace(/^'|'$/g, "").replace(/''/g, "'");
function parseAtom(t) {
  let m;
  if ((m = /^(startsWith|endsWith|contains)\(\s*([\w./]+)\s*,\s*'((?:[^']|'')*)'\s*\)$/.exec(t))) return { attr: m[2], op: m[1], value: m[3].replace(/''/g, "'"), valueType: "string" };
  if ((m = /^([\w./]+)\s+in\s*\(\s*((?:'(?:[^']|'')*'\s*,?\s*)*)\)$/.exec(t))) return { attr: m[1], op: "in", value: [...m[2].matchAll(/'((?:[^']|'')*)'/g)].map((x) => x[1].replace(/''/g, "'")).join(","), valueType: "string" };
  if ((m = /^([\w./]+)\s+(eq|ne|gt|ge|lt|le)\s+(.+)$/.exec(t))) {
    const v = m[3].trim();
    if (/^'.*'$/s.test(v)) return { attr: m[1], op: m[2], value: unq(v), valueType: "string" };
    if (/^(true|false)$/.test(v)) return { attr: m[1], op: m[2], value: v, valueType: "bool" };
    if (/^-?\d+(\.\d+)?$/.test(v)) return { attr: m[1], op: m[2], value: v, valueType: "number" };
  }
  return null;
}
export function parseGraphFilter(filter) {
  const rows = []; let ok = true;
  for (const part of splitTopLevel(filter)) {
    let t = part.text.trim(), open = 0;
    while (t.startsWith("(")) { open++; t = t.slice(1).trim(); }
    let atom = null, close = 0, trail = (/\)*$/.exec(t) || [""])[0].length;
    for (let k = 0; k <= trail && !atom; k++) { atom = parseAtom(t.slice(0, t.length - k).trim()); close = k; }
    if (!atom) { ok = false; break; }
    // The builder wraps every condition in its own ( ), so a pair around a single condition is
    // just that wrapper, not a group the user made — drop it to avoid double-wrapping on re-save.
    if (open >= 1 && close >= 1) { open--; close--; }
    rows.push(newGraphFilterRow({ ...atom, joiner: part.joiner, groupOpen: open, groupClose: close }));
  }
  return { rows: ok ? rows : [], ok };
}
export function parseGraphUrl(url) {
  const u = String(url).trim().replace(/^https:\/\/graph\.microsoft\.com/i, "");
  const m = /^\/(v1\.0|beta)(\/[^?]*)?(?:\?(.*))?$/.exec(u);
  if (!m) return { error: "That doesn't look like a Graph URL (expected https://graph.microsoft.com/v1.0/…)." };
  const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  const path = m[2] || "", known = GRAPH_ENDPOINTS.find((e) => e.id !== "custom" && e.path === path);
  const out = { apiVersion: m[1], endpointId: known ? known.id : "custom", customPath: known ? "" : path, select: [], rows: [], orderBy: "", orderDir: "asc", top: "", count: false, expand: "", search: "", notes: [] };
  for (const pair of (m[3] || "").split("&").filter(Boolean)) {
    const eq = pair.indexOf("="), k = dec(pair.slice(0, eq < 0 ? undefined : eq)), v = eq < 0 ? "" : dec(pair.slice(eq + 1));
    if (k === "$select") out.select = v.split(",").map((x) => x.trim()).filter(Boolean);
    else if (k === "$filter") { const r = parseGraphFilter(v); out.rows = r.rows; if (!r.ok) out.notes.push(`The $filter couldn't be split into conditions, so it wasn't loaded: ${v}`); }
    else if (k === "$orderby") { const [p, d] = v.trim().split(/\s+/); out.orderBy = p || ""; out.orderDir = /^desc$/i.test(d) ? "desc" : "asc"; }
    else if (k === "$top") out.top = v;
    else if (k === "$count") out.count = v === "true";
    else if (k === "$expand") out.expand = v;
    else if (k === "$search") out.search = v;
    else out.notes.push(`Parameter ${k} isn't supported by the builder and was skipped.`);
  }
  return out;
}
export function parseGraphBatch(text) {
  let j; try { j = JSON.parse(text); } catch { return { error: "That saved batch isn't valid JSON." }; }
  if (!j || !Array.isArray(j.requests)) return { error: "No \"requests\" array found." };
  return { rows: j.requests.map((r) => newBatchRow({ method: r.method || "GET", url: r.url || "", body: r.body ? JSON.stringify(r.body, null, 2) : "", dependsOn: Array.isArray(r.dependsOn) ? String(r.dependsOn[0] ?? "") : "" })) };
}


// ---- "Repeat one request for a list of IDs" ----
// One value per line (commas and semicolons also separate); blanks and duplicates are dropped.
export function parseIdList(text) {
  const seen = new Set(), ids = []; let dupes = 0;
  for (const raw of String(text || "").split(/[\n\r,;]+/)) {
    const v = raw.trim(); if (!v) continue;
    if (seen.has(v.toLowerCase())) { dupes += 1; continue; }
    seen.add(v.toLowerCase()); ids.push(v);
  }
  return { ids, dupes };
}
// Object IDs and UPNs both work in the same path position; "#" (guest UPNs), spaces and the like are encoded, "@" is left readable.
export const encodeBatchId = (v) => encodeURIComponent(v).replace(/%40/g, "@");
// {id} is replaced in the URL (encoded) and in the body (escaped for a JSON string).
export function expandBatchTemplate({ method = "GET", url = "", body = "", ids = [] }) {
  return ids.map((id) => ({ method, url: String(url).split("{id}").join(encodeBatchId(id)), body: String(body).split("{id}").join(JSON.stringify(id).slice(1, -1)), dependsOn: "" }));
}
export function splitBatches(rows, limit = GRAPH_BATCH_LIMIT) {
  const out = []; for (let i = 0; i < rows.length; i += limit) out.push(rows.slice(i, i + limit)); return out;
}
