// ---- GUID / ImmutableId -------------------------------------------------
// AD stores objectGUID as 16 bytes with the first three fields little-endian
// (same as .NET Guid.ToByteArray()). ImmutableId = base64 of those bytes.
const h2 = (b) => b.toString(16).padStart(2, "0");
const reorder = (b) => [b[3], b[2], b[1], b[0], b[5], b[4], b[7], b[6], ...b.slice(8)]; // its own inverse

export function guidToBytes(text) {
  const hex = text.replace(/[{}\s-]/g, "");
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) throw new Error("Not a valid GUID (expected 32 hex digits).");
  return reorder(hex.match(/../g).map((x) => parseInt(x, 16)));
}
export function bytesToGuid(bytes) {
  const x = reorder(bytes).map(h2).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
export const bytesToBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
export function base64ToBytes(s) {
  let bin; try { bin = atob(s.trim()); } catch { throw new Error("Not valid base64."); }
  return [...bin].map((c) => c.charCodeAt(0));
}
export const bytesToHex = (bytes) => bytes.map(h2).join(" ");
export const bytesToLdap = (bytes) => bytes.map((b) => "\\" + h2(b)).join("");
const sepHexBytes = (s) => { const c = s.replace(/\\|0x|[\s:,]/gi, ""); return /^([0-9a-f]{2})+$/i.test(c) && c !== s.trim() ? c.match(/../g).map((x) => parseInt(x, 16)) : null; };

// Accepts a GUID, an ImmutableId (base64) or raw objectGUID bytes (space / colon / \xx separated).
export function parseGuidInput(input) {
  const s = input.trim();
  if (!s) throw new Error("");
  const raw = /[\s:\\,]/.test(s) ? sepHexBytes(s) : null;
  if (raw) { if (raw.length !== 16) throw new Error("Expected 16 bytes."); return { bytes: raw, detected: "Raw objectGUID bytes" }; }
  if (/^[A-Za-z0-9+/]{22}==$/.test(s)) return { bytes: base64ToBytes(s), detected: "ImmutableId (base64)" };
  return { bytes: guidToBytes(s), detected: "GUID" };
}

// ---- SID ----------------------------------------------------------------
export function sidToBytes(text) {
  const m = text.trim().match(/^S-(\d+)-(\d+)((?:-\d+)*)$/i);
  if (!m) throw new Error("Not a valid SID string (expected S-1-5-21-…).");
  const subs = m[3].split("-").filter(Boolean).map(Number);
  const auth = BigInt(m[2]);
  if (subs.length > 15) throw new Error("Too many sub-authorities.");
  const out = [Number(m[1]), subs.length];
  for (let i = 5; i >= 0; i--) out.push(Number((auth >> BigInt(8 * i)) & 0xffn));
  for (const s of subs) out.push(s & 255, (s >>> 8) & 255, (s >>> 16) & 255, (s >>> 24) & 255);
  return out;
}
export function bytesToSid(b) {
  if (b.length < 8) throw new Error("Too short for a SID.");
  const n = b[1];
  if (b.length !== 8 + 4 * n) throw new Error(`Length ${b.length} doesn't match ${n} sub-authorities (expected ${8 + 4 * n} bytes).`);
  let auth = 0n; for (let i = 2; i < 8; i++) auth = (auth << 8n) | BigInt(b[i]);
  const subs = []; for (let i = 0; i < n; i++) { const o = 8 + 4 * i; subs.push((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0); }
  return `S-${b[0]}-${auth}${subs.map((s) => "-" + s).join("")}`;
}
export function parseSidInput(input) {
  const s = input.trim();
  if (!s) throw new Error("");
  if (/^S-/i.test(s)) return { bytes: sidToBytes(s), sid: s.toUpperCase(), detected: "SID string" };
  const sep = /[\s:\\,]/.test(s) ? sepHexBytes(s) : null;
  if (sep) return { bytes: sep, sid: bytesToSid(sep), detected: "Binary SID (hex bytes)" };
  if (/^([0-9a-f]{2})+$/i.test(s)) { const b = s.match(/../g).map((x) => parseInt(x, 16)); return { bytes: b, sid: bytesToSid(b), detected: "Binary SID (hex)" }; }
  const b = base64ToBytes(s); return { bytes: b, sid: bytesToSid(b), detected: "Binary SID (base64)" };
}
export const WELL_KNOWN_RIDS = { 500: "Administrator", 501: "Guest", 502: "krbtgt", 512: "Domain Admins", 513: "Domain Users", 514: "Domain Guests", 515: "Domain Computers", 516: "Domain Controllers", 518: "Schema Admins", 519: "Enterprise Admins", 520: "Group Policy Creator Owners", 525: "Protected Users" };
export function sidParts(sid) {
  const p = sid.split("-"); const rid = Number(p[p.length - 1]);
  const isDomain = p[2] === "5" && p[3] === "21" && p.length === 8;
  return { domain: isDomain ? p.slice(0, -1).join("-") : null, rid: isDomain ? rid : null, name: isDomain ? WELL_KNOWN_RIDS[rid] || null : null };
}

// ---- userAccountControl ---------------------------------------------------
export const UAC_FLAGS = [
  [0x1, "SCRIPT", "Logon script will be run"], [0x2, "ACCOUNTDISABLE", "Account is disabled"], [0x8, "HOMEDIR_REQUIRED", "Home folder required"],
  [0x10, "LOCKOUT", "Account is locked out"], [0x20, "PASSWD_NOTREQD", "No password required"], [0x40, "PASSWD_CANT_CHANGE", "User cannot change password"],
  [0x80, "ENCRYPTED_TEXT_PWD_ALLOWED", "Reversible password encryption"], [0x100, "TEMP_DUPLICATE_ACCOUNT", "Temporary duplicate account"],
  [0x200, "NORMAL_ACCOUNT", "Normal user account"], [0x800, "INTERDOMAIN_TRUST_ACCOUNT", "Interdomain trust account"],
  [0x1000, "WORKSTATION_TRUST_ACCOUNT", "Computer account"], [0x2000, "SERVER_TRUST_ACCOUNT", "Domain controller account"],
  [0x10000, "DONT_EXPIRE_PASSWORD", "Password never expires"], [0x20000, "MNS_LOGON_ACCOUNT", "MNS logon account"],
  [0x40000, "SMARTCARD_REQUIRED", "Smart card required for logon"], [0x80000, "TRUSTED_FOR_DELEGATION", "Trusted for Kerberos delegation"],
  [0x100000, "NOT_DELEGATED", "Sensitive — cannot be delegated"], [0x200000, "USE_DES_KEY_ONLY", "Use DES encryption only"],
  [0x400000, "DONT_REQ_PREAUTH", "Kerberos pre-auth not required"], [0x800000, "PASSWORD_EXPIRED", "Password has expired"],
  [0x1000000, "TRUSTED_TO_AUTH_FOR_DELEGATION", "Trusted to authenticate for delegation"], [0x4000000, "PARTIAL_SECRETS_ACCOUNT", "Read-only DC account"],
];
export function parseUac(text) {
  const t = text.trim();
  if (!t) throw new Error("");
  const n = /^0x[0-9a-f]+$/i.test(t) ? parseInt(t, 16) : /^\d+$/.test(t) ? Number(t) : NaN;
  if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) throw new Error("Enter a whole number (decimal or 0x hex).");
  return n;
}
export const uacFlagsSet = (n) => UAC_FLAGS.filter(([bit]) => (n & bit) !== 0).map(([, name]) => name);
export function uacUnknownBits(n) { const known = UAC_FLAGS.reduce((a, [b]) => a | b, 0); return (n & ~known) >>> 0; }
export const UAC_COMMON = [[512, "Enabled"], [514, "Disabled"], [66048, "Enabled, pwd never expires"], [66050, "Disabled, pwd never expires"], [544, "Enabled, pwd not required"], [4096, "Workstation"], [532480, "Domain controller"]];
