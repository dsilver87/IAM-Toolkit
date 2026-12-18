// The toolbar icon opens the toolkit in a full tab, or focuses it if it's already open.
const PAGE = "panel.html?tab=1";

chrome.action.onClicked.addListener(async () => {
  try {
    let existing = null;
    if (chrome.runtime.getContexts) { // Chrome / Edge
      const ctxs = await chrome.runtime.getContexts({ contextTypes: ["TAB"] });
      const c = ctxs.find((x) => x.documentUrl && x.documentUrl.includes("panel.html"));
      if (c) existing = { id: c.tabId, windowId: c.windowId };
    } else { // Firefox has no getContexts: look the tab up by its URL instead
      const [t] = await chrome.tabs.query({ url: chrome.runtime.getURL("panel.html") + "*" });
      if (t) existing = { id: t.id, windowId: t.windowId };
    }
    if (existing) {
      await chrome.tabs.update(existing.id, { active: true });
      await chrome.windows.update(existing.windowId, { focused: true });
      return;
    }
  } catch {}
  chrome.tabs.create({ url: chrome.runtime.getURL(PAGE) });
});

// "NEW" badge on the toolbar icon until What's new has been opened for this version (updates arrive as zips, so it's easy to miss one).
const CUR = chrome.runtime.getManifest().version;
async function refreshBadge() {
  try {
    const { lastSeenVersion } = await chrome.storage.local.get("lastSeenVersion");
    const isNew = lastSeenVersion !== CUR;
    await chrome.action.setBadgeText({ text: isNew ? "NEW" : "" });
    if (isNew) { await chrome.action.setBadgeBackgroundColor({ color: "#00b8d9" }); try { await chrome.action.setBadgeTextColor({ color: "#000000" }); } catch {} }
  } catch {}
}
chrome.runtime.onInstalled.addListener(refreshBadge);
chrome.runtime.onStartup.addListener(refreshBadge);
chrome.storage.onChanged.addListener((c) => { if (c.lastSeenVersion) refreshBadge(); });
refreshBadge();

// The toolbar icon follows the accent colour chosen in Settings. recolorPixels is the same rule as lib/logo.js (a service worker can't import it).
function recolorPixels(data, hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || "")); if (!m) return data;
  const ar = parseInt(m[1].slice(0, 2), 16), ag = parseInt(m[1].slice(2, 4), 16), ab = parseInt(m[1].slice(4, 6), 16);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const t = Math.max(0, Math.min(1, ((g + b) / 2 - r - 30) / 180)); if (!t) continue;
    const k = Math.max(g, b) / 255;
    data[i] = Math.round(r * (1 - t) + ar * k * t); data[i + 1] = Math.round(g * (1 - t) + ag * k * t); data[i + 2] = Math.round(b * (1 - t) + ab * k * t);
  }
  return data;
}
async function paintIcon() {
  try {
    const { accent } = await chrome.storage.local.get("accent");
    if (!accent || typeof OffscreenCanvas === "undefined") { await chrome.action.setIcon({ path: { 16: "icons/icon16.png", 32: "icons/icon32.png", 48: "icons/icon48.png" } }); return; }
    const imageData = {};
    for (const n of [16, 32, 48]) {
      const bmp = await createImageBitmap(await (await fetch(chrome.runtime.getURL(`icons/icon${n}.png`))).blob());
      const c = new OffscreenCanvas(n, n), x = c.getContext("2d"); x.drawImage(bmp, 0, 0, n, n);
      const d = x.getImageData(0, 0, n, n); recolorPixels(d.data, accent); imageData[n] = d;
    }
    await chrome.action.setIcon({ imageData });
  } catch {}
}
chrome.storage.onChanged.addListener((c) => { if (c.accent) paintIcon(); });
paintIcon();
