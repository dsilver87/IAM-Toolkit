import { createStatus } from "./status.js";
import { h, exampleChips } from "./builder.js";
import {
  bytesToGuid, bytesToBase64, bytesToHex, bytesToLdap, parseGuidInput, parseSidInput, sidParts,
  UAC_FLAGS, UAC_COMMON, parseUac, uacUnknownBits,
} from "./lib/identity.js";

const kv = (a, b) => h("div", { class: "kv" }, h("span", { class: "a" }, a),
  h("span", { class: "b", title: "Click to copy", onclick: () => navigator.clipboard.writeText(String(b)) }, String(b)));
const field = (ph, on, rows = 2) => h("textarea", { rows, style: "width:100%;margin-top:6px", placeholder: ph, spellcheck: "false", oninput: (e) => on(e.target.value) });

function converter({ title, hint, placeholder, parse, render, examples }) {
  const out = h("div"), err = h("div", { class: "err" }), det = h("div", { class: "hint", style: "margin-top:4px" });
  const draw = (v) => {
    out.replaceChildren(); err.textContent = ""; det.textContent = "";
    if (!v.trim()) return;
    try { const r = parse(v); det.textContent = "Detected: " + r.detected; out.replaceChildren(...render(r)); } catch (e) { err.textContent = e.message; }
  };
  const ta = field(placeholder, draw);
  const root = h("div", {}, h("div", { class: "panel" }, h("span", { class: "label" }, title), ta, examples ? exampleChips(examples, (v) => { ta.value = v; draw(v); }) : null, det, err,
    h("div", { class: "hint", style: "margin-top:6px" }, hint)), out);
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, h("button", { class: "btn", onclick: () => { ta.value = ""; draw(""); ta.focus(); } }, "Clear"));
  return root;
}

export const createGuidView = () => converter({
  title: "GUID ↔ ImmutableId", placeholder: "objectGUID, ImmutableId (base64) or raw bytes — paste any",
  hint: "AD stores objectGUID with the first three fields byte-swapped; ImmutableId is the base64 of those bytes (same as .NET Guid.ToByteArray()). Click any result to copy it.",
  parse: parseGuidInput,
  examples: [["objectGUID", "b8f6a8d4-3c1e-4e7a-9a52-6f1d0c2b7e91"], ["ImmutableId", "1KgFuB4zek6aUm8dDCt+kQ=="]],
  render: ({ bytes }) => [h("div", { class: "panel" },
    kv("GUID", bytesToGuid(bytes)), kv("ImmutableId (base64)", bytesToBase64(bytes)),
    kv("objectGUID bytes (hex)", bytesToHex(bytes)), kv("LDAP filter form", bytesToLdap(bytes)))],
});

export const createSidView = () => converter({
  title: "SID ↔ binary", placeholder: "S-1-5-21-… or binary SID (hex / base64)",
  hint: "Entra's onPremisesSecurityIdentifier is the string form; AD's objectSid is binary. Click any result to copy it.",
  parse: parseSidInput,
  examples: [["Domain user", "S-1-5-21-1004336348-1177238915-682003330-1105"], ["Administrators", "S-1-5-32-544"], ["Domain Admins", "S-1-5-21-1004336348-1177238915-682003330-512"]],
  render: ({ bytes, sid }) => {
    const p = sidParts(sid);
    return [h("div", { class: "panel" }, kv("SID", sid), kv("Binary (hex)", bytesToHex(bytes)), kv("Binary (base64)", bytesToBase64(bytes)), kv("LDAP filter form", bytesToLdap(bytes)),
      ...(p.domain ? [kv("Domain SID", p.domain), kv("RID", p.rid + (p.name ? ` (${p.name})` : ""))] : []))];
  },
});

export function createUacView() {
  let n = 512;
  const input = h("input", { class: "mono val", style: "width:100%;margin-top:6px", value: "512", spellcheck: "false", oninput: (e) => { fromText(e.target.value); } });
  const err = h("div", { class: "err" }), info = h("div", { class: "hint", style: "margin-top:6px" }), grid = h("div", { class: "panel" });
  const chips = h("div", { class: "chips" }, UAC_COMMON.map(([v, l]) => h("button", { onclick: () => { n = v; input.value = String(n); err.textContent = ""; drawGrid(); } }, `${v} · ${l}`)));

  function fromText(v) { try { n = parseUac(v); err.textContent = ""; drawGrid(); } catch (e) { err.textContent = e.message; } }
  function drawGrid() {
    const unk = uacUnknownBits(n);
    info.textContent = `Decimal ${n} · hex 0x${n.toString(16).toUpperCase()}` + (unk ? ` · unknown bits 0x${unk.toString(16).toUpperCase()}` : "");
    grid.replaceChildren(h("div", { class: "label" }, "Flags"), ...UAC_FLAGS.map(([bit, name, desc]) => {
      const cb = h("input", { type: "checkbox", onchange: (e) => { n = e.target.checked ? (n | bit) >>> 0 : (n & ~bit) >>> 0; input.value = String(n); drawGrid(); } });
      cb.checked = (n & bit) !== 0;
      return h("label", { class: "opt" }, cb, h("span", {}, h("span", { class: "mono" }, name), h("small", {}, `0x${bit.toString(16).toUpperCase()} · ${desc}`)));
    }));
  }
  drawGrid();
  const root = h("div", {}, h("div", { class: "panel" }, h("span", { class: "label" }, "userAccountControl"), input, err, info, chips,
    h("div", { class: "hint", style: "margin-top:8px" }, "Type a value (decimal or 0x hex) to decode it, or tick flags to build one.")), grid);
  const status = createStatus();
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, h("button", { class: "btn", onclick: () => { n = 0; input.value = "0"; err.textContent = ""; drawGrid(); } }, "Clear flags"), status.el,
    h("span", { class: "spacer" }), h("button", { class: "btn primary", title: "Copy the decimal value", onclick: () => { navigator.clipboard.writeText(String(n)); status.show(`✓ Copied ${n}`, { kind: "neu", ttl: 2000 }); } }, "Copy"));
  return root;
}
