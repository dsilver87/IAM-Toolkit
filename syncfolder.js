// Settings sync folder (Chrome and Edge). The folder handle lives in this browser's IndexedDB; the sync rules are in lib/foldersync.js.
import { syncOnce, SYNC_FILE, OLD_FILE, ROOT } from "./lib/foldersync.js";
import { cleanQuickAdds, cleanPins, cleanBool } from "./lib/extras.js";

export const supported = () => typeof window.showDirectoryPicker === "function";
const KEYS = ["savedRules", "accentPairs", "mergeCombos", "findPresets", "workflows", "workspaces", "csvQuickAdds", "timeZoneSettings", "showExamples", "refOrder"];
let timer = null, busy = false, applying = false;

const idb = () => new Promise((res, rej) => { const q = indexedDB.open("iam-toolkit-sync", 1); q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
const kv = async (mode, fn) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("kv", mode), s = t.objectStore("kv"), r = fn(s); t.oncomplete = () => { d.close(); res(r && r.result); }; t.onerror = () => { d.close(); rej(t.error); }; }); };
const get = (k) => kv("readonly", (s) => s.get(k));
const put = (k, v) => kv("readwrite", (s) => s.put(v, k));
const del = (k) => kv("readwrite", (s) => s.delete(k));

const emit = (text) => { try { dispatchEvent(new CustomEvent("iamsync", { detail: text })); } catch {} };

export async function info() {
  if (!supported()) return { supported: false };
  const h = await get("handle");
  let perm = ""; try { perm = h ? await h.queryPermission({ mode: "readwrite" }) : ""; } catch {}
  return { supported: true, connected: !!h, name: h ? h.name : "", perm, auto: (await get("auto")) !== false, last: (await get("last")) || "" };
}
export async function setAuto(on) { await put("auto", !!on); if (on) schedule(500); }

async function allowed(h, ask) {
  const o = { mode: "readwrite" };
  if ((await h.queryPermission(o)) === "granted") return true;
  return ask && (await h.requestPermission(o)) === "granted";
}

async function getState() {
  const s = await chrome.storage.local.get(KEYS), T = window.IAMTheme, ls = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const theme = ls("theme");
  return { savedRules: s.savedRules || [], accentPairs: s.accentPairs || [], mergeCombos: s.mergeCombos || [], findPresets: s.findPresets || [], workflows: s.workflows || [], workspaces: s.workspaces || [], csvQuickAdds: s.csvQuickAdds || [], tzPins: cleanPins(s.timeZoneSettings && s.timeZoneSettings.pins), showExamples: cleanBool(s.showExamples), bracketSteppers: ls("bracketSteppers") === "1" ? true : ls("bracketSteppers") === "0" ? false : null, refOrder: s.refOrder || {},
    theme: theme === "light" || theme === "dark" ? theme : null, accent: T ? T.stored() : null, accent2: T ? T.stored2() : null };
}
async function setState(st) {
  applying = true;
  try {
    const had = (await chrome.storage.local.get("findPresets")).findPresets !== undefined, hadWf = (await chrome.storage.local.get("workflows")).workflows !== undefined, hadWs = (await chrome.storage.local.get("workspaces")).workspaces !== undefined;   // the same for workflows   // never touched = the starter presets are in use, so don't replace them with an empty list
    const cur = await chrome.storage.local.get(["csvQuickAdds", "timeZoneSettings"]);
    await chrome.storage.local.set({ ...(cur.csvQuickAdds !== undefined || st.csvQuickAdds.length ? { csvQuickAdds: st.csvQuickAdds } : {}),   // never edited = the built-in quick adds are in use
      ...(cur.timeZoneSettings !== undefined || st.tzPins.length ? { timeZoneSettings: { ...(cur.timeZoneSettings || {}), pins: st.tzPins } } : {}),   // the chosen zone stays local: it follows the computer
      ...(typeof st.showExamples === "boolean" ? { showExamples: st.showExamples } : {}) });
    if (typeof st.bracketSteppers === "boolean") { try { localStorage.setItem("bracketSteppers", st.bracketSteppers ? "1" : "0"); } catch {} }
    await chrome.storage.local.set({ savedRules: st.savedRules, accentPairs: st.accentPairs, mergeCombos: st.mergeCombos, refOrder: st.refOrder, ...(had || st.findPresets.length ? { findPresets: st.findPresets } : {}), ...(hadWf || st.workflows.length ? { workflows: st.workflows } : {}), ...(hadWs || (st.workspaces || []).length ? { workspaces: st.workspaces || [] } : {}) });
    const root = document.documentElement;
    if (st.theme) { localStorage.setItem("theme", st.theme); root.setAttribute("data-theme", st.theme); } else { localStorage.removeItem("theme"); root.removeAttribute("data-theme"); }
    const T = window.IAMTheme; if (T) T.setAccent(st.accent || null, st.accent2 || null);
  } finally { setTimeout(() => { applying = false; }, 400); }
}

// interactive = a click, so the browser may ask for access to the folder again
export async function syncNow(interactive = false) {
  if (!supported() || busy) return null;
  const h = await get("handle");
  if (!h) return null;
  busy = true;
  try {
    if (!(await allowed(h, interactive))) { const t = "Click Sync now to allow access to the folder again."; emit(t); return { ok: false, message: t, needsAccess: true }; }
    const notFound = (e) => e && e.name === "NotFoundError";
    const dirAt = async (parts, create) => { let d = await h.getDirectoryHandle(ROOT, { create }); for (const p of parts) d = await d.getDirectoryHandle(p, { create }); return d; };
    const listFiles = async (dir, prefix = "") => {
      const out = [];
      for await (const [name, e] of dir.entries()) {
        if (e.kind === "directory") { if (name !== "_deleted") out.push(...(await listFiles(e, prefix + name + "/"))); }
        else if (name.endsWith(".json")) out.push({ path: prefix + name, text: await (await e.getFile()).text() });
      }
      return out;
    };
    const write1 = async (dir, name, text) => { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); };
    const io = {
      list: async () => { try { return await listFiles(await h.getDirectoryHandle(ROOT)); } catch (e) { if (notFound(e)) return []; throw e; } },
      put: async (path, text) => { const parts = path.split("/"), name = parts.pop(); await write1(await dirAt(parts, true), name, text); },
      remove: async (path, toDeleted) => {   // a deleted item's file is kept under _deleted/, so a mistake can be undone by hand
        const parts = path.split("/"), name = parts.pop(), dir = await dirAt(parts, false);
        if (toDeleted) { const text = await (await (await dir.getFileHandle(name)).getFile()).text(); await write1(await dirAt(["_deleted", ...parts], true), name, text); }
        await dir.removeEntry(name);
      },
      readOld: async () => { try { return await (await (await h.getFileHandle(SYNC_FILE)).getFile()).text(); } catch (e) { if (notFound(e)) return null; throw e; } },
      archiveOld: async (text) => { await write1(h, OLD_FILE, text); await h.removeEntry(SYNC_FILE); },
      getState, setState, base: (await get("base")) || {}, version: chrome.runtime.getManifest().version,
    };
    const r = await syncOnce(io);
    if (r.ok) await put("base", r.base);
    const msg = `${r.ok ? "" : "Sync stopped: "}${r.message}${r.ok ? ` ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}`;
    await put("last", msg); emit(msg);
    if (r.ok && r.changed) emit("changed");
    return r;
  } catch (e) {
    const t = `Sync stopped: ${e && e.message ? e.message : e}`; emit(t); return { ok: false, message: t };
  } finally { busy = false; }
}

export async function connect() {
  const h = await window.showDirectoryPicker({ id: "iam-toolkit-sync", mode: "readwrite" });
  await put("handle", h); await del("base"); await put("auto", true);
  return syncNow(true);
}
export async function disconnect() { await del("handle"); await del("base"); await del("last"); emit("Disconnected."); }

function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => syncNow(false), ms); }

// Call once when the panel opens: sync now, and again a few seconds after anything that is synced changes.
// The listeners are always on (cheap); each change checks whether a folder is connected and automatic sync is on.
let watching = false;
const maybe = async (ms) => { try { const i = await info(); if (i.connected && i.auto) schedule(ms); } catch {} };
export async function startAuto() {
  if (!supported() || watching) return;
  watching = true;
  maybe(1200);
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && !applying && KEYS.some((k) => k in ch)) maybe(4000); }); } catch {}
  addEventListener("iam-settings-changed", () => { if (!applying) maybe(4000); });
  addEventListener("storage", (e) => { if (!applying && ["theme", "accent", "accent2"].includes(e.key)) maybe(4000); });
}
export const nudge = () => maybe(800); // after Settings are saved
