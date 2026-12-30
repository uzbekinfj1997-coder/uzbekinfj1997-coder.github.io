"use strict";
(() => {
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const text = (id, value) => { $(id).textContent = value; };
  function showProgress() {
    for (const book of window.StudyBooks) {
      const progress = SoraCoins.progressOf(book, book.id === "sbr" ? "sora.studyQuest.v1" : undefined);
      const { passed, stages } = SoraCoins.bookSummary(book, progress);
      const badge = $(book.id).closest(".resume-item").querySelector(".category");
      badge.textContent = Math.floor(100 * passed / (stages || 1)) + "%";
    }
    const best = read("sora.2048.best"), frog = read("sora.frogMarbles.v1"), hunt = read("sora.chickenHunt.scores.v1");
    if (best) text("bestScore", "Best · " + SoraCoins.fmt(best));
    if (frog?.unlocked) text("frogLevel", "Level " + frog.unlocked);
    if (hunt?.[0]) text("huntScore", "Best · " + SoraCoins.fmt(hunt[0].score));
  }
  function tier() {
    const rank = SoraCoins.tierOf(SoraCoins.state().earned);
    text("tier", rank.name + " · Tier " + (1 + SoraCoins.TIERS.findIndex(t => t[0] === rank.from)));
  }
  text("greeting", SoraPlayers.here()?.name || "Player");
  showProgress();
  tier();
  SoraCoins.onChange(tier);
  window.addEventListener("pageshow", e => { if (e.persisted) { showProgress(); tier(); } });

  const dialog = $("jump"), input = dialog.querySelector("input");
  const unavailable = [...document.querySelectorAll("[data-unavailable]")].map(card => card.dataset.unavailable);
  const available = path => !(window.SORA_STATIC && path === "/club-bank/") && !unavailable.some(prefix => path.startsWith(prefix));
  for (const link of document.querySelectorAll("a[href]")) {
    if (!available(link.pathname)) {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
    }
  }
  for (const fold of document.querySelectorAll(".dashboard details")) {
    const key = "sora.home." + fold.id;
    fold.querySelector(".count").textContent = fold.querySelectorAll(".resume-item").length;
    try { fold.open = sessionStorage.getItem(key) === "open"; } catch { /* start folded */ }
    new MutationObserver(() => {
      try { sessionStorage.setItem(key, fold.open ? "open" : "closed"); } catch { /* storage disabled */ }
    }).observe(fold, { attributes: true, attributeFilter: ["open"] });
  }
  const links = [...document.querySelectorAll(".resume-item[href]")].map(a =>
    [a.querySelector("strong")?.textContent || a.querySelector(".desktop")?.textContent || a.textContent.trim(), a.href]);
  links.push(...[["Account", "/account/"], ["Club Bank", "/club-bank/"]].filter(([, path]) => available(path)));
  function filter() {
    const hits = links.filter(([name]) => name.toLowerCase().includes(input.value.trim().toLowerCase()));
    $("matches").replaceChildren(...hits.map(([name, href]) => el("a", { href }, name)));
    if (!hits.length) text("matches", "No matches");
  }
  $("jumpOpen").onclick = () => { input.value = ""; filter(); dialog.showModal(); input.focus(); };
  input.oninput = filter;
  input.onkeydown = e => { if (e.key === "Enter") $("matches").querySelector("a")?.click(); };
  document.addEventListener("keydown", e => {
    if (e.target.closest("input, textarea, [contenteditable]") || document.querySelector(".set-modal, .sheet:not([hidden])")) return;
    if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault(); $("jumpOpen").click();
    }
  });
})();
