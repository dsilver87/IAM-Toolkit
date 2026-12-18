// Builds the guide's sidebar from its headings, highlights the section being read and filters the list.
const heads = [...document.querySelectorAll("main h2, main h3")], nav = document.getElementById("tn"), links = [];
heads.forEach((h, i) => {
  if (!h.id) h.id = "s-" + i + "-" + h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const a = document.createElement("a"); a.href = "#" + h.id; a.textContent = h.textContent; if (h.tagName === "H3") a.className = "sub";
  nav.append(a); links.push([a, h]);
});
try { document.getElementById("tv").textContent = "Version " + chrome.runtime.getManifest().version; } catch {}
const mark = () => {
  let cur = links[0];
  for (const l of links) if (l[1].getBoundingClientRect().top <= 80) cur = l; else break;
  links.forEach(([a]) => a.classList.toggle("on", a === cur[0]));
  const t = cur[0].offsetTop - nav.offsetTop; if (t < nav.scrollTop || t + 30 > nav.scrollTop + nav.clientHeight) nav.scrollTop = t - 60;
};
addEventListener("scroll", mark, { passive: true }); addEventListener("hashchange", mark); mark();
document.getElementById("tf").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  links.forEach(([a, h]) => { a.hidden = !!q && !(a.textContent.toLowerCase().includes(q) || h.textContent.toLowerCase().includes(q)); });
});
