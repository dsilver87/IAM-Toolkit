import { describe, it, expect } from "vitest";
import { guidToBytes, bytesToGuid, bytesToBase64, parseGuidInput, bytesToLdap, sidToBytes, bytesToSid, parseSidInput, sidParts, parseUac, uacFlagsSet, uacUnknownBits } from "./identity.js";

describe("GUID / ImmutableId", () => {
  const guid = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
  it("matches .NET ToByteArray byte order", () => {
    expect(bytesToBase64(guidToBytes(guid))).toBe("1MOyofblkHirze8SNFZ4kA==");
  });
  it("round-trips GUID <-> ImmutableId", () => {
    const { bytes, detected } = parseGuidInput("1MOyofblkHirze8SNFZ4kA==");
    expect(detected).toBe("ImmutableId (base64)");
    expect(bytesToGuid(bytes)).toBe(guid);
  });
  it("accepts braces, no hyphens and raw bytes", () => {
    expect(bytesToGuid(parseGuidInput("{A1B2C3D4-E5F6-7890-ABCD-EF1234567890}").bytes)).toBe(guid);
    expect(bytesToGuid(parseGuidInput("a1b2c3d4e5f67890abcdef1234567890").bytes)).toBe(guid);
    const raw = parseGuidInput("d4 c3 b2 a1 f6 e5 90 78 ab cd ef 12 34 56 78 90");
    expect(raw.detected).toBe("Raw objectGUID bytes"); expect(bytesToGuid(raw.bytes)).toBe(guid);
    expect(bytesToGuid(parseGuidInput("\\d4\\c3\\b2\\a1\\f6\\e5\\90\\78\\ab\\cd\\ef\\12\\34\\56\\78\\90").bytes)).toBe(guid);
  });
  it("builds the LDAP escaped form and rejects junk", () => {
    expect(bytesToLdap(guidToBytes(guid))).toBe("\\d4\\c3\\b2\\a1\\f6\\e5\\90\\78\\ab\\cd\\ef\\12\\34\\56\\78\\90");
    expect(() => parseGuidInput("not a guid")).toThrow();
  });
});

describe("SID", () => {
  const sid = "S-1-5-21-1004336348-1177238915-682003330-512";
  it("round-trips string <-> bytes", () => { expect(bytesToSid(sidToBytes(sid))).toBe(sid); });
  it("encodes the known well-known SID S-1-5-32-544", () => {
    expect(sidToBytes("S-1-5-32-544")).toEqual([1, 2, 0, 0, 0, 0, 0, 5, 32, 0, 0, 0, 32, 2, 0, 0]);
  });
  it("parses hex and base64 input", () => {
    const b = sidToBytes(sid);
    expect(parseSidInput(b.map((x) => x.toString(16).padStart(2, "0")).join("")).sid).toBe(sid);
    expect(parseSidInput(btoa(String.fromCharCode(...b))).sid).toBe(sid);
  });
  it("finds domain and well-known RID", () => {
    expect(sidParts(sid)).toEqual({ domain: "S-1-5-21-1004336348-1177238915-682003330", rid: 512, name: "Domain Admins" });
  });
});

describe("userAccountControl", () => {
  it("decodes common values", () => {
    expect(uacFlagsSet(514)).toEqual(["ACCOUNTDISABLE", "NORMAL_ACCOUNT"]);
    expect(uacFlagsSet(66048)).toEqual(["NORMAL_ACCOUNT", "DONT_EXPIRE_PASSWORD"]);
  });
  it("parses decimal and hex, flags unknown bits", () => {
    expect(parseUac("0x200")).toBe(512); expect(parseUac("66050")).toBe(66050);
    expect(() => parseUac("abc")).toThrow();
    expect(uacUnknownBits(512 | 0x4)).toBe(4);
  });
});
