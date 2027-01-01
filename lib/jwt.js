export function base64UrlDecodeJwt(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4 !== 0) s += "=";
  const binary = atob(s);
  try {
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return binary;
  }
}

export function decodeJwt(token) {
  const parts = token.trim().split(".");
  if (parts.length < 2) throw new Error("Not a valid JWT — expected header.payload[.signature].");
  const part = (raw, what) => {
    try { const v = JSON.parse(base64UrlDecodeJwt(raw)); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch {}
    throw new Error(`The ${what} isn't readable. A token is three parts joined by dots, each Base64URL text. Check that the whole token was copied.`);
  };
  const header = part(parts[0], "header");
  const payload = part(parts[1], "payload");
  return { header, payload, signature: parts[2] || "" };
}

export const JWT_WELL_KNOWN_CLAIMS = [
  ["iss", "Issuer"], ["sub", "Subject"], ["aud", "Audience"], ["tid", "Tenant ID"], ["oid", "Object ID"],
  ["upn", "User principal name"], ["unique_name", "Unique name"], ["preferred_username", "Preferred username"],
  ["appid", "App ID"], ["azp", "Authorized party"], ["roles", "App roles"], ["scp", "Scopes"], ["ver", "Token version"], ["name", "Name"],
];
export const JWT_TIME_CLAIMS = { exp: "Expires", nbf: "Not valid before", iat: "Issued at" };

export function jwtTimeUntil(date) {
  const diffMs = date.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const mins = Math.floor(abs / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  let human;
  if (days > 0) human = `${days}d ${hours % 24}h`;
  else if (hours > 0) human = `${hours}h ${mins % 60}m`;
  else human = `${mins}m`;
  return diffMs >= 0 ? `in ${human}` : `${human} ago`;
}

