import { describe, it, expect } from "vitest";
import { dateToFileTime, fileTimeToDate } from "./filetime.js";

describe("Windows FileTime conversion", () => {
  it("round-trips the current time exactly", () => {
    const now = new Date();
    const ft = dateToFileTime(now);
    const back = fileTimeToDate(ft.toString());
    expect(back.getTime()).toBe(now.getTime());
  });

  it("matches a known reference value (2020-01-01 00:00:00 UTC)", () => {
    const date = fileTimeToDate("132223104000000000");
    expect(date.toISOString()).toBe("2020-01-01T00:00:00.000Z");
  });

  it("produces values beyond Number.MAX_SAFE_INTEGER without losing precision", () => {
    const ft = dateToFileTime(new Date());
    expect(ft > BigInt(Number.MAX_SAFE_INTEGER)).toBe(true);
    // if this were done with plain Number math it would round and fail the round-trip test above
  });
});
