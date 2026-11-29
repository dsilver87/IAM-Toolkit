// Line diff (LCS) with context collapsing. Pure functions.

const MAX_CELLS = 9_000_000;

export function diffLines(aText, bText, { ignoreWhitespace = false, ignoreCase = false } = {}) {
  const a = String(aText ?? "").split(/\r?\n/), b = String(bText ?? "").split(/\r?\n/);
  const norm = (s) => { let x = s; if (ignoreWhitespace) x = x.trim().replace(/\s+/g, " "); if (ignoreCase) x = x.toLowerCase(); return x; };
  const na = a.map(norm), nb = b.map(norm);

  let pre = 0;
  while (pre < a.length && pre < b.length && na[pre] === nb[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && na[a.length - 1 - suf] === nb[b.length - 1 - suf]) suf++;
  const ma = a.length - pre - suf, mb = b.length - pre - suf;
  if (ma * mb > MAX_CELLS) return { error: `These inputs are too large to compare here (${a.length} vs ${b.length} lines with few matches). Trim them and try again.` };

  // LCS table over the differing middle section
  const w = mb + 1, t = new Uint16Array((ma + 1) * w);
  for (let i = ma - 1; i >= 0; i--)
    for (let j = mb - 1; j >= 0; j--)
      t[i * w + j] = na[pre + i] === nb[pre + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);

  const ops = [];
  for (let i = 0; i < pre; i++) ops.push({ type: "eq", text: a[i], a: i + 1, b: i + 1 });
  let i = 0, j = 0;
  while (i < ma || j < mb) {
    if (i < ma && j < mb && na[pre + i] === nb[pre + j]) { ops.push({ type: "eq", text: a[pre + i], a: pre + i + 1, b: pre + j + 1 }); i++; j++; }
    else if (i < ma && (j === mb || t[(i + 1) * w + j] >= t[i * w + j + 1])) { ops.push({ type: "del", text: a[pre + i], a: pre + i + 1 }); i++; }
    else { ops.push({ type: "add", text: b[pre + j], b: pre + j + 1 }); j++; }
  }
  for (let k = suf; k > 0; k--) ops.push({ type: "eq", text: a[a.length - k], a: a.length - k + 1, b: b.length - k + 1 });

  const added = ops.filter((o) => o.type === "add").length, removed = ops.filter((o) => o.type === "del").length;
  return { ops, added, removed, same: added === 0 && removed === 0 };
}

// Keep changed lines plus `context` lines around them; replace long unchanged runs with a { type: "skip", count } marker.
export function collapseContext(ops, context = 3) {
  const keep = new Array(ops.length).fill(false);
  ops.forEach((o, i) => { if (o.type !== "eq") for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) keep[k] = true; });
  const out = []; let skipped = 0;
  ops.forEach((o, i) => {
    if (keep[i]) { if (skipped) { out.push({ type: "skip", count: skipped }); skipped = 0; } out.push(o); } else skipped++;
  });
  if (skipped) out.push({ type: "skip", count: skipped });
  return out;
}
