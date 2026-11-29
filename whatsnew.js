import { CHANGELOG } from "./changelog.js";
const log = document.getElementById("log");
const cur = chrome.runtime.getManifest().version;
for (const r of CHANGELOG) {
  const h2 = document.createElement("h2"); h2.textContent = `Version ${r.version}`;
  const sm = document.createElement("small"); sm.textContent = r.date + (r.version === cur ? " · installed" : ""); h2.append(sm);
  const ul = document.createElement("ul");
  for (const t of r.items) { const li = document.createElement("li"); li.textContent = t; ul.append(li); }
  log.append(h2, ul);
}
chrome.storage.local.set({ lastSeenVersion: cur });
