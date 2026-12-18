// Backup / restore of saved items and settings as one JSON file.
export const BACKUP_APP = "iam-toolkit";
const KINDS = ["saviynt", "entra", "entra-device", "graph-query", "graph-batch", "saviynt-csv", "fill-item", "account-csv", "ref-endpoint", "ref-customprop", "ref-extattr", "ref-employeetype", "ref-ctable", "ref-crow", "analytics"];

export function buildBackup({ savedRules = [], theme = null, accent = null, refOrder = null } = {}, version = "") {
  return JSON.stringify({ app: BACKUP_APP, version, exported: new Date().toISOString(), savedRules, settings: { theme, ...(/^#[0-9a-f]{6}$/i.test(accent || "") ? { accent: accent.toLowerCase() } : {}), ...(refOrder && Object.keys(refOrder).length ? { refOrder } : {}) } }, null, 2);
}

// Returns { ok, savedRules, settings, skipped } or { ok:false, error }. Only well-formed saved items are kept.
// Dropdown order per References table: { tableId: "az" | "listed" }. Anything else is dropped.
const cleanOrder = (o) => { if (!o || typeof o !== "object" || Array.isArray(o)) return null; const out = Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[\w-]{1,40}$/.test(k) && (v === "az" || v === "listed"))); return Object.keys(out).length ? out : null; };

export function parseBackup(text) {
  let d; try { d = JSON.parse(text); } catch { return { ok: false, error: "That isn't a JSON file." }; }
  if (!d || d.app !== BACKUP_APP || !Array.isArray(d.savedRules)) return { ok: false, error: "That isn't an IAM Toolkit backup." };
  const good = d.savedRules.filter((s) => s && KINDS.includes(s.kind) && typeof s.text === "string" && s.text.trim());
  const s = d.settings || {};
  return { ok: true, savedRules: good.map((x) => (typeof x.name === "string" && x.name ? { kind: x.kind, text: x.text, name: x.name } : { kind: x.kind, text: x.text })), skipped: d.savedRules.length - good.length,
    settings: { theme: ["light", "dark"].includes(s.theme) ? s.theme : null, ...(/^#[0-9a-f]{6}$/i.test(s.accent || "") ? { accent: s.accent.toLowerCase() } : {}), ...(cleanOrder(s.refOrder) ? { refOrder: cleanOrder(s.refOrder) } : {}) } }; // older backups may carry an openMode; it is ignored
}

// Add incoming items that aren't already saved (same kind and text).
export function mergeSaved(existing, incoming) {
  const seen = new Set(existing.map((s) => s.kind + "\u0000" + s.text)), out = [...existing]; let added = 0;
  for (const s of incoming) { const k = s.kind + "\u0000" + s.text; if (!seen.has(k)) { seen.add(k); out.push(s); added++; } }
  return { list: out, added, duplicates: incoming.length - added };
}
