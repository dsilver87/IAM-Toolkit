export const CHAR_SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  numbers: "0123456789",
  symbols: "!@#$%^&*()_+-=[]{}|;:,.<>?",
};

// Characters that are easy to misread or mistype when a password is shown
// on screen or read aloud — 0/O, 1/l/I.
const AMBIGUOUS_CHARS = new Set("0O1lI");

function stripAmbiguous(str) {
  return [...str].filter((c) => !AMBIGUOUS_CHARS.has(c)).join("");
}

export function buildCharset(options) {
  let set = "";
  if (options.lower) set += CHAR_SETS.lower;
  if (options.upper) set += CHAR_SETS.upper;
  if (options.numbers) set += CHAR_SETS.numbers;
  if (options.symbols) set += CHAR_SETS.symbols;
  if (options.excludeAmbiguous) set = stripAmbiguous(set);
  return set;
}

// Rejection sampling against crypto.getRandomValues so every index in
// [0, max) is equally likely — a plain `byte % max` would bias toward the
// low end of the range whenever 256 isn't a multiple of max.
export function secureRandomInt(max) {
  if (max <= 0 || max > 256) throw new Error("max must be between 1 and 256");
  const range = 256 - (256 % max);
  const buf = new Uint8Array(1);
  let byte;
  do {
    crypto.getRandomValues(buf);
    byte = buf[0];
  } while (byte >= range);
  return byte % max;
}

function secureShuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// options.min = { lower, upper, numbers, symbols } — minimum count per selected type (default 1 each).
// options.maxSymbols — optional cap on symbols (null/undefined/"" = no cap).
export function generatePassword(options) {
  const { length = 16 } = options;
  const categories = ["lower", "upper", "numbers", "symbols"].filter((c) => options[c]);
  if (categories.length === 0) throw new Error("Select at least one character type.");

  const fullCharset = buildCharset(options);
  if (fullCharset.length === 0) throw new Error("No characters available — turn off 'exclude ambiguous' or enable another character type.");

  const mins = Object.fromEntries(categories.map((c) => [c, Math.max(0, Math.floor(Number(options.min?.[c] ?? 1)) || 0)]));
  const minTotal = Object.values(mins).reduce((a, b) => a + b, 0);
  if (length < minTotal) throw new Error(`Length must be at least ${minTotal} to fit the minimum counts.`);
  const capRaw = options.maxSymbols;
  const hasCap = options.symbols && capRaw !== null && capRaw !== undefined && capRaw !== "";
  const cap = hasCap ? Math.max(0, Math.floor(Number(capRaw))) : Infinity;
  if (hasCap && cap < mins.symbols) throw new Error(`Maximum symbols (${cap}) is lower than the minimum (${mins.symbols}).`);

  const setFor = (cat) => (options.excludeAmbiguous ? stripAmbiguous(CHAR_SETS[cat]) : CHAR_SETS[cat]);
  const pick = (set) => set[secureRandomInt(set.length)];

  // Take each type's minimum first, fill the rest from the combined set (respecting the
  // symbol cap), then shuffle so the guaranteed characters aren't always in the same places.
  const chars = [];
  categories.forEach((cat) => { for (let i = 0; i < mins[cat]; i++) chars.push(pick(setFor(cat))); });
  let symbolCount = mins.symbols || 0;
  const symbolSet = new Set(options.symbols ? setFor("symbols") : "");
  const noSymbols = [...fullCharset].filter((c) => !symbolSet.has(c)).join("");
  while (chars.length < length) {
    const pool = symbolCount >= cap ? noSymbols : fullCharset;
    if (pool.length === 0) throw new Error("Only symbols are selected, so the symbol maximum can't be met for this length.");
    const c = pick(pool);
    if (symbolSet.has(c)) symbolCount++;
    chars.push(c);
  }
  return secureShuffle(chars).join("");
}

export function estimateEntropyBits(length, charsetSize) {
  if (charsetSize <= 1) return 0;
  return Math.round(length * Math.log2(charsetSize) * 10) / 10;
}

export function entropyLabel(bits) {
  if (bits < 28) return { label: "Weak", tone: "err" };
  if (bits < 36) return { label: "Fair", tone: "warn" };
  if (bits < 60) return { label: "Good", tone: "good" };
  if (bits < 128) return { label: "Strong", tone: "ok" };
  return { label: "Very strong", tone: "ok" };
}
