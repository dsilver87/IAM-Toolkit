// Backup / restore of saved items and settings as one JSON file.
import { cleanCombos, mergeCombos } from "./csvmerge.js";
import { cleanFindPresets, mergeFindPresets } from "./findreplace.js";
import { cleanWorkflows, mergeWorkflows } from "./workflows.js";
import { cleanWorkspaces, mergeWorkspaces } from "./workspaces.js";
import { BACKUP_FORMAT } from "./schema.js";
import { cleanQuickAdds, mergeQuickAdds, cleanPins, mergePins, cleanBool } from "./extras.js";
export const BACKUP_APP = "iam-toolkit";
export { cleanCombos, mergeCombos, cleanFindPresets, mergeFindPresets, cleanWorkflows, mergeWorkflows, cleanQuickAdds, mergeQuickAdds, cleanPins, mergePins, cleanWorkspaces, mergeWorkspaces };
const KINDS = ["saviynt", "entra", "entra-device", "graph-query", "graph-batch", "saviynt-csv", "fill-item", "account-csv", "ref-endpoint", "ref-customprop", "ref-extattr", "ref-employeetype", "ref-ctable", "ref-crow", "analytics"];

// Saved colour pairs: up to 8, each { name (unique, up to 24 characters), p (primary or null for the default cyan), s (section colour or null for automatic) }.
export const MAX_PAIRS = 8;
const HEX = /^#[0-9a-f]{6}$/i;
export const cleanName = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 24);
export function cleanPairs(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const q of list) {
    if (!q || typeof q !== "object") continue;
    const name = cleanName(q.name), key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key); out.push({ name, p: HEX.test(q.p || "") ? q.p.toLowerCase() : null, s: HEX.test(q.s || "") ? q.s.toLowerCase() : null });
    if (out.length >= MAX_PAIRS) break;
  }
  return out;
}
// Add incoming pairs whose name isn't already used, up to the limit.
export function mergePairs(existing, incoming) {
  const out = cleanPairs(existing); let added = 0;
  for (const q of cleanPairs(incoming)) { if (out.length >= MAX_PAIRS) break; if (!out.some((x) => x.name.toLowerCase() === q.name.toLowerCase())) { out.push(q); added++; } }
  return { list: out, added };
}

export function buildBackup({ savedRules = [], theme = null, accent = null, accent2 = null, accentPairs = null, mergeCombos: combos = null, findPresets = null, workflows = null, csvQuickAdds = null, tzPins = null, showExamples = null, bracketSteppers = null, workspaces = null, refOrder = null } = {}, version = "") {
  return JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, version, exported: new Date().toISOString(), savedRules, settings: { theme, ...(HEX.test(accent || "") ? { accent: accent.toLowerCase() } : {}), ...(HEX.test(accent2 || "") ? { accent2: accent2.toLowerCase() } : {}), ...(cleanPairs(accentPairs).length ? { accentPairs: cleanPairs(accentPairs) } : {}), ...(cleanCombos(combos).length ? { mergeCombos: cleanCombos(combos) } : {}), ...(cleanFindPresets(findPresets).length ? { findPresets: cleanFindPresets(findPresets) } : {}), ...(cleanWorkflows(workflows).length ? { workflows: cleanWorkflows(workflows) } : {}), ...(cleanQuickAdds(csvQuickAdds).length ? { csvQuickAdds: cleanQuickAdds(csvQuickAdds) } : {}), ...(cleanPins(tzPins).length ? { tzPins: cleanPins(tzPins) } : {}), ...(cleanBool(showExamples) !== null ? { showExamples } : {}), ...(cleanBool(bracketSteppers) !== null ? { bracketSteppers } : {}), ...(cleanWorkspaces(workspaces).length ? { workspaces: cleanWorkspaces(workspaces) } : {}), ...(refOrder && Object.keys(refOrder).length ? { refOrder } : {}) } }, null, 2);
}

// Returns { ok, savedRules, settings, skipped } or { ok:false, error }. Only well-formed saved items are kept.
// Dropdown order per References table: { tableId: "az" | "listed" }. Anything else is dropped.
const cleanOrder = (o) => { if (!o || typeof o !== "object" || Array.isArray(o)) return null; const out = Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && (v === "az" || v === "listed"))); return Object.keys(out).length ? out : null; };

export function parseBackup(text) {
  let d; try { d = JSON.parse(text); } catch { return { ok: false, error: "That isn't a JSON file." }; }
  if (!d || d.app !== BACKUP_APP || !Array.isArray(d.savedRules)) return { ok: false, error: "That isn't an IAM Toolkit backup." };
  if (Number.isInteger(d.format) && d.format > BACKUP_FORMAT) return { ok: false, error: "That backup was made by a newer version of IAM Toolkit. Update the extension first." };
  const good = d.savedRules.filter((s) => s && KINDS.includes(s.kind) && typeof s.text === "string" && s.text.trim());
  const s = d.settings || {};
  return { ok: true, savedRules: good.map((x) => (typeof x.name === "string" && x.name ? { kind: x.kind, text: x.text, name: x.name } : { kind: x.kind, text: x.text })), skipped: d.savedRules.length - good.length,
    settings: { theme: ["light", "dark"].includes(s.theme) ? s.theme : null, ...(HEX.test(s.accent || "") ? { accent: s.accent.toLowerCase() } : {}), ...(HEX.test(s.accent2 || "") ? { accent2: s.accent2.toLowerCase() } : {}), ...(cleanPairs(s.accentPairs).length ? { accentPairs: cleanPairs(s.accentPairs) } : {}), ...(cleanCombos(s.mergeCombos).length ? { mergeCombos: cleanCombos(s.mergeCombos) } : {}), ...(cleanFindPresets(s.findPresets).length ? { findPresets: cleanFindPresets(s.findPresets) } : {}), ...(cleanWorkflows(s.workflows).length ? { workflows: cleanWorkflows(s.workflows) } : {}), ...(cleanQuickAdds(s.csvQuickAdds).length ? { csvQuickAdds: cleanQuickAdds(s.csvQuickAdds) } : {}), ...(cleanPins(s.tzPins).length ? { tzPins: cleanPins(s.tzPins) } : {}), ...(cleanBool(s.showExamples) !== null ? { showExamples: s.showExamples } : {}), ...(cleanBool(s.bracketSteppers) !== null ? { bracketSteppers: s.bracketSteppers } : {}), ...(cleanWorkspaces(s.workspaces).length ? { workspaces: cleanWorkspaces(s.workspaces) } : {}), ...(cleanOrder(s.refOrder) ? { refOrder: cleanOrder(s.refOrder) } : {}) } }; // older backups may carry an openMode; it is ignored
}

// Add incoming items that aren't already saved (same kind and text).
export function mergeSaved(existing, incoming) {
  const seen = new Set(existing.map((s) => s.kind + "\u0000" + s.text)), out = [...existing]; let added = 0;
  for (const s of incoming) { const k = s.kind + "\u0000" + s.text; if (!seen.has(k)) { seen.add(k); out.push(s); added++; } }
  return { list: out, added, duplicates: incoming.length - added };
}
