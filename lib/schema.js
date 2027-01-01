// Storage schema versions and one-time migrations. Pure logic: the caller reads storage, asks what to change, and applies it.
// Version 1 is everything up to 1.4.x (no version key). Version 2 (2.0.0) drops the renamed tool ids and the old tab-name keys.
export const SCHEMA_VERSION = 2;
export const BACKUP_FORMAT = 2;

// Tool ids that were renamed before 2.0. Only the migration knows about them now.
const OLD_IDS = { "saviynt-csv": "saviynt-user-import-csv", "tools-password": "tools-password-generator", "saviynt-rule-builder": "saviynt-saviynt-rule-builder", "microsoft-group-members-csv": "microsoft-entra-group-members-csv" };
// Tab names used before tools had ids.
const OLD_SECTIONS = { "Rule builders": null, "MS Graph": "Microsoft", Graph: "Microsoft", Cron: "Time", JWT: "Decoders", Identity: "Decoders", Password: "Tools" };
const SEC_KEY = { Saviynt: "saviynt", Microsoft: "microsoft", Decoders: "identity", Time: "time", Tools: "tools" };

// tools: [{ id, sec, name }] as the panel defines them. Returns { from, to, set, remove, newer }.
export function planMigration(stored, tools) {
  const s = stored || {}, from = Number.isInteger(s.schemaVersion) ? s.schemaVersion : 1;
  if (from > SCHEMA_VERSION) return { from, to: from, set: {}, remove: [], newer: true };
  if (from === SCHEMA_VERSION) return { from, to: from, set: {}, remove: [], newer: false };
  const set = { schemaVersion: SCHEMA_VERSION }, remove = [];
  const ids = new Set((tools || []).map((t) => t.id));
  // lastTool: map an old id, or work it out from the old tab name and sub-tab.
  let id = s.lastTool;
  if (id && !ids.has(id)) id = OLD_IDS[id] || null;
  if (id && !ids.has(id)) id = null;
  if (!id && s.lastTabName) {
    const sec = s.lastTabName in OLD_SECTIONS ? (OLD_SECTIONS[s.lastTabName] || (s["sub:rules"] === "Entra" ? "Microsoft" : "Saviynt")) : s.lastTabName;
    const sub = SEC_KEY[sec] && s["sub:" + SEC_KEY[sec]];
    const t = (tools || []).find((x) => x.sec === sec && x.name === sub) || (tools || []).find((x) => x.sec === sec);
    if (t) id = t.id;
  }
  if (id) { if (id !== s.lastTool) set.lastTool = id; } else if (s.lastTool !== undefined) remove.push("lastTool");
  for (const k of Object.keys(s)) if (k === "lastTabName" || k.startsWith("sub:")) remove.push(k);
  return { from, to: SCHEMA_VERSION, set, remove, newer: false };
}

// chrome.storage.local.get(null) -> apply the plan. Returns the plan.
export async function migrateStorage(area, tools) {
  const plan = planMigration(await area.get(null), tools);
  if (plan.newer) return plan;
  if (Object.keys(plan.set).length) await area.set(plan.set);
  if (plan.remove.length) await area.remove(plan.remove);
  return plan;
}
