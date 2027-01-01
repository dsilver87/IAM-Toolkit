// Stacks CSV parts off the main thread so a very large file doesn't freeze the page. The same mergeParts the page uses.
import { mergeParts } from "./lib/csvmerge.js";
onmessage = (e) => {
  try { postMessage({ id: e.data.id, ok: true, merged: mergeParts(e.data.files) }); }
  catch (err) { postMessage({ id: e.data.id, ok: false, error: String(err && err.message || err) }); }
};
