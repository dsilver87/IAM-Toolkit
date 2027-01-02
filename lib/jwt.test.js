import { describe, it, expect } from "vitest";
import { decodeJwt } from "./jwt.js";

const b64 = (o) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

describe("decodeJwt", () => {
  it("decodes a normal token", () => {
    const r = decodeJwt(`${b64({ alg: "RS256" })}.${b64({ sub: "x" })}.sig`);
    expect(r.header.alg).toBe("RS256"); expect(r.payload.sub).toBe("x"); expect(r.signature).toBe("sig");
  });
  it("says a single piece is not a token", () => { expect(() => decodeJwt("abc")).toThrow(/expected header/); });
  it("gives a readable message for pieces that are not Base64URL JSON", () => {
    expect(() => decodeJwt("not.a.token")).toThrow(/header isn't readable/);
    expect(() => decodeJwt(`${b64({ a: 1 })}.zzzz.x`)).toThrow(/payload isn't readable/);
  });
  it("refuses a header that is not an object", () => { expect(() => decodeJwt(`${b64([1])}.${b64({})}.x`)).toThrow(/header isn't readable/); });
});
