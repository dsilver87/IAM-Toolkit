// Ranking for the attribute / column suggestion lists. Strict substring matching (ignoring case, spaces, dashes and underscores),
// best matches first: exact, then a number match (65 finds customproperty65 before anything else containing 65), then starts-with, then contains.
const norm = (s) => String(s ?? "").toLowerCase().replace(/[\s_\-]+/g, "");
export function rankOptions(query, options, limit = Infinity) {
  const q = norm(query);
  if (!q) return options.slice(0, limit);
  const numeric = /^\d+$/.test(q), scored = [];
  options.forEach((o, i) => {
    const n = norm(o), at = n.indexOf(q);
    if (at < 0) return;
    const tail = /\d+$/.exec(n)?.[0];
    const rank = n === q ? 0 : numeric && tail === q ? 1 : at === 0 ? 2 : 3;
    scored.push([rank, at, i, o]);
  });
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return scored.slice(0, limit).map((x) => x[3]);
}
