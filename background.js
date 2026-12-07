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
