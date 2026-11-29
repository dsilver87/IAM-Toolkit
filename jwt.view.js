import { createStatus } from "./status.js";
import { h, exampleChips } from "./builder.js";
import { fmtLocal } from "./fmt.js";
import { highlightJson as highlight } from "./highlight.js";
import { decodeJwt, JWT_WELL_KNOWN_CLAIMS, JWT_TIME_CLAIMS, jwtTimeUntil } from "./lib/jwt.js";

const kv = (a, b, amber) => h("div", { class: "kv" }, h("span", { class: "a" }, a), h("span", { class: "b" + (amber ? " amber" : ""), title: "Click to copy", onclick: () => navigator.clipboard.writeText(String(b)) }, String(b)));

export function createJwtView() {
  const out = h("div"), err = h("div", { class: "err" });
  const ta = h("textarea", { rows: 5, style: "width:100%", placeholder: "Paste an access/ID token (eyJ...)", spellcheck: "false", oninput: draw });
  let payloadText = "";
  function draw() {
    payloadText = "";
    const raw = ta.value.trim(); out.replaceChildren(); err.textContent = "";
    if (!raw) return;
    let r; try { r = decodeJwt(raw); } catch (e) { err.textContent = e.message; return; }
    payloadText = JSON.stringify(r.payload, null, 2);
    const now = Date.now(), exp = r.payload.exp ? new Date(r.payload.exp * 1000) : null, nbf = r.payload.nbf ? new Date(r.payload.nbf * 1000) : null;
    const expired = exp && exp.getTime() < now, early = nbf && nbf.getTime() > now;
    const nodes = [];
    if (exp || nbf) nodes.push(h("div", { class: "banner " + (expired ? "bad" : early ? "warn" : "ok") },
      expired ? `Expired ${jwtTimeUntil(exp)}` : early ? `Not yet valid — becomes valid ${jwtTimeUntil(nbf)}` : exp ? `Valid — expires ${jwtTimeUntil(exp)}` : "No expiry claim"));
    const claims = [
      ...Object.entries(JWT_TIME_CLAIMS).filter(([k]) => r.payload[k] != null).map(([k, l]) => kv(l, fmtLocal(new Date(r.payload[k] * 1000)), true)),
      ...JWT_WELL_KNOWN_CLAIMS.filter(([k]) => r.payload[k] != null).map(([k, l]) => kv(l, Array.isArray(r.payload[k]) ? r.payload[k].join(", ") : r.payload[k])),
    ];
    nodes.push(h("div", { class: "panel" }, h("span", { class: "label" }, "Key claims"), ...claims));
    nodes.push(h("div", { class: "panel" }, h("span", { class: "label" }, "Header"), h("pre", { class: "json" }, ...highlight(JSON.stringify(r.header, null, 2)))));
    nodes.push(h("div", { class: "panel" }, h("span", { class: "label" }, "Payload"), h("pre", { class: "json" }, ...highlight(JSON.stringify(r.payload, null, 2)))));
    nodes.push(h("div", { class: "panel" }, h("span", { class: "label" }, "Signature (raw, unverified)"), h("pre", { style: "color:var(--muted)" }, r.signature || "(none)")));
    out.replaceChildren(...nodes);
  }
  const b64u = (o) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const sample = (secs) => () => { const n = Math.floor(Date.now() / 1000);
    return b64u({ typ: "JWT", alg: "RS256", kid: "example" }) + "." + b64u({ iss: "https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/v2.0", aud: "api://example", sub: "example-subject",
      name: "Example User", preferred_username: "user@example.edu.au", scp: "User.Read", iat: n - 600, nbf: n - 600, exp: n + secs }) + ".c2lnbmF0dXJl"; };
  const root = h("div", {}, h("div", { class: "panel" }, h("span", { class: "label" }, "Token"), ta, exampleChips([["Valid token", sample(3000)], ["Expired token", sample(-300)]], (v) => { ta.value = v; draw(); }), err,
    h("div", { class: "hint", style: "margin-top:6px" }, "Decodes only — the signature is not verified. Tokens are never stored or sent anywhere.")), out);
  const status = createStatus();
  root.toolbar = h("div", { class: "line", style: "margin:0;width:100%" }, h("button", { class: "btn", onclick: () => { ta.value = ""; draw(); ta.focus(); } }, "Clear"), status.el,
    h("span", { class: "spacer" }), h("button", { class: "btn primary", title: "Copy the decoded payload as JSON", onclick: () => { if (!payloadText) return; navigator.clipboard.writeText(payloadText); status.show("✓ Copied the payload", { kind: "neu", ttl: 2000 }); } }, "Copy"));
  return root;
}
