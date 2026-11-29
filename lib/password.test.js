import { describe, it, expect } from "vitest";
import { buildCharset, secureRandomInt, generatePassword, estimateEntropyBits, entropyLabel, CHAR_SETS } from "./password.js";

describe("buildCharset", () => {
  it("combines only the selected categories", () => {
    const set = buildCharset({ lower: true, upper: false, numbers: true, symbols: false });
    expect(set).toBe(CHAR_SETS.lower + CHAR_SETS.numbers);
  });

  it("strips ambiguous characters when requested", () => {
    const set = buildCharset({ lower: true, upper: true, numbers: true, symbols: false, excludeAmbiguous: true });
    expect(set).not.toContain("0");
    expect(set).not.toContain("O");
    expect(set).not.toContain("1");
    expect(set).not.toContain("l");
    expect(set).not.toContain("I");
  });

  it("returns empty string when nothing is selected", () => {
    expect(buildCharset({})).toBe("");
  });
});

describe("secureRandomInt", () => {
  it("always returns a value within [0, max)", () => {
    for (let i = 0; i < 500; i++) {
      const n = secureRandomInt(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
    }
  });

  it("covers the full range given enough samples", () => {
    const seen = new Set();
    for (let i = 0; i < 500; i++) seen.add(secureRandomInt(5));
    expect(seen.size).toBe(5);
  });
});

describe("generatePassword", () => {
  it("produces a password of the requested length", () => {
    const pw = generatePassword({ length: 24, lower: true, upper: true, numbers: true, symbols: true });
    expect(pw).toHaveLength(24);
  });

  it("only uses characters from the enabled categories", () => {
    const allowed = new Set(CHAR_SETS.lower + CHAR_SETS.numbers);
    const pw = generatePassword({ length: 30, lower: true, upper: false, numbers: true, symbols: false });
    expect([...pw].every((c) => allowed.has(c))).toBe(true);
  });

  it("includes at least one character from every enabled category (run many times to catch flukes)", () => {
    for (let trial = 0; trial < 50; trial++) {
      const pw = generatePassword({ length: 12, lower: true, upper: true, numbers: true, symbols: true });
      expect([...pw].some((c) => CHAR_SETS.lower.includes(c))).toBe(true);
      expect([...pw].some((c) => CHAR_SETS.upper.includes(c))).toBe(true);
      expect([...pw].some((c) => CHAR_SETS.numbers.includes(c))).toBe(true);
      expect([...pw].some((c) => CHAR_SETS.symbols.includes(c))).toBe(true);
    }
  });

  it("excludes ambiguous characters when requested", () => {
    for (let trial = 0; trial < 30; trial++) {
      const pw = generatePassword({ length: 40, lower: true, upper: true, numbers: true, symbols: false, excludeAmbiguous: true });
      expect(pw).not.toMatch(/[0O1lI]/);
    }
  });

  it("throws when no category is selected", () => {
    expect(() => generatePassword({ length: 16 })).toThrow(/at least one/i);
  });

  it("throws when length is too short to fit every selected category", () => {
    expect(() => generatePassword({ length: 2, lower: true, upper: true, numbers: true, symbols: true })).toThrow(/at least/i);
  });
});

describe("estimateEntropyBits", () => {
  it("computes length * log2(charsetSize)", () => {
    expect(estimateEntropyBits(16, 26)).toBeCloseTo(16 * Math.log2(26), 1);
  });

  it("returns 0 for a charset of size 1 or less", () => {
    expect(estimateEntropyBits(16, 1)).toBe(0);
    expect(estimateEntropyBits(16, 0)).toBe(0);
  });
});

describe("entropyLabel", () => {
  it("labels low bits as weak and high bits as very strong", () => {
    expect(entropyLabel(20).label).toBe("Weak");
    expect(entropyLabel(150).label).toBe("Very strong");
  });
});

describe("per-type minimums and symbol cap", () => {
  const count = (pw, set) => [...pw].filter((c) => set.includes(c)).length;
  const base = { lower: true, upper: true, numbers: true, symbols: true };
  it("honours minimum counts", () => {
    for (let i = 0; i < 100; i++) {
      const pw = generatePassword({ ...base, length: 16, min: { lower: 2, upper: 2, numbers: 3, symbols: 2 } });
      expect(pw).toHaveLength(16);
      expect(count(pw, CHAR_SETS.lower)).toBeGreaterThanOrEqual(2);
      expect(count(pw, CHAR_SETS.upper)).toBeGreaterThanOrEqual(2);
      expect(count(pw, CHAR_SETS.numbers)).toBeGreaterThanOrEqual(3);
      expect(count(pw, CHAR_SETS.symbols)).toBeGreaterThanOrEqual(2);
    }
  });
  it("never exceeds the symbol cap", () => {
    for (let i = 0; i < 200; i++) {
      const pw = generatePassword({ ...base, length: 24, min: { symbols: 1 }, maxSymbols: 2 });
      const n = count(pw, CHAR_SETS.symbols);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(2);
    }
  });
  it("allows a minimum of 0 and a cap of 0", () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword({ ...base, length: 20, min: { symbols: 0 }, maxSymbols: 0 });
      expect(count(pw, CHAR_SETS.symbols)).toBe(0);
    }
  });
  it("rejects impossible combinations", () => {
    expect(() => generatePassword({ ...base, length: 6, min: { lower: 2, upper: 2, numbers: 2, symbols: 2 } })).toThrow(/at least 8/);
    expect(() => generatePassword({ ...base, length: 16, min: { symbols: 3 }, maxSymbols: 2 })).toThrow(/lower than the minimum/);
    expect(() => generatePassword({ lower: false, upper: false, numbers: false, symbols: true, length: 10, maxSymbols: 3 })).toThrow(/symbol maximum/);
  });
  it("defaults to one of each type when no minimums are given", () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword({ ...base, length: 4 });
      expect(count(pw, CHAR_SETS.symbols)).toBe(1);
    }
  });
});
