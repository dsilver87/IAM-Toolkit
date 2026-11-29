// Base64 and URL encode/decode. Pure functions.

const bytesToBin = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return s; };
const binToBytes = (bin) => Uint8Array.from(bin, (c) => c.charCodeAt(0));

export function textToBytes(text, encoding = "utf8") {
  if (encoding === "utf16le") {
    const out = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); out[i * 2] = c & 0xff; out[i * 2 + 1] = c >> 8; }
    return out;
  }
  return new TextEncoder().encode(text);
}

export function b64Encode(text, { encoding = "utf8", urlSafe = false, pad = true } = {}) {
  let out = btoa(bytesToBin(textToBytes(text, encoding)));
  if (urlSafe) out = out.replace(/\+/g, "-").replace(/\//g, "_");
  if (!pad || urlSafe && !pad) out = out.replace(/=+$/, "");
  return out;
}

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");

// Accepts standard or URL-safe Base64, with or without padding, and ignores whitespace.
export function b64Decode(input, { encoding = "utf8" } = {}) {
  let s = String(input ?? "").replace(/\s+/g, "");
  if (s === "") return { text: "", bytes: new Uint8Array(0) };
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(s)) return { error: "That isn't valid Base64 — it contains characters outside A–Z, a–z, 0–9, + / (or - _) and =." };
  s = s.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (s.length % 4 === 1) return { error: "That isn't valid Base64 — the length is impossible (a stray character?)." };
  s += "=".repeat((4 - (s.length % 4)) % 4);
  let bytes;
  try { bytes = binToBytes(atob(s)); } catch { return { error: "That isn't valid Base64." }; }
  try {
    const text = new TextDecoder(encoding === "utf16le" ? "utf-16le" : "utf-8", { fatal: true }).decode(bytes);
    return { text, bytes };
  } catch {
    return { text: null, bytes, hex: hex(bytes), note: `The ${bytes.length} decoded bytes aren't valid ${encoding === "utf16le" ? "UTF-16LE" : "UTF-8"} text, so they're shown as hex.` };
  }
}

export function urlEncode(text, mode = "component") {
  try { return { text: mode === "full" ? encodeURI(text) : encodeURIComponent(text) }; }
  catch { return { error: "Can't encode — the text contains an unpaired surrogate character." }; }
}

export function urlDecode(text, { plusAsSpace = false } = {}) {
  try { return { text: decodeURIComponent(plusAsSpace ? String(text).replace(/\+/g, " ") : String(text)) }; }
  catch { return { error: "Malformed percent-encoding (a % isn't followed by two hex digits, or the bytes aren't valid UTF-8)." }; }
}
