"use strict";
(() => {
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const text = (id, value) => { $(id).textContent = value; };
  function showProgress() {
    const [sbr, surahs] = window.StudyBooks;
    const progress = SoraCoins.progressOf(sbr, "sora.studyQuest.v1");
    const lists = sbr.chapters.flatMap(c => c.lists);
    const record = l => progress.lists?.[l.id];
    const passed = l => record(l)?.best >= 0.8;
    const count = lists.filter(passed).length;
    const due = lists.filter(l => record(l)?.due != null && record(l).due <= Date.now());
    // Resume in the same chapter order as nextStage in Studies.
    const from = lists.reduce((best, l, i) => (record(l)?.last || 0) > (record(lists[best])?.last || 0) ? i : best, 0);
    const next = due[0] || [...lists.slice(from), ...lists.slice(0, from)].find(l => !passed(l));
    const percent = Math.floor(count * 100 / lists.length);
    text("nextStage", next?.name || "Strategic Business Reporting");
    text("percent", percent + "% complete");
    text("done", count + " / " + lists.length + " stages passed");
    text("due", due.length + (due.length === 1 ? " review due" : " reviews due"));
    $("complete").max = lists.length;
    $("complete").value = count;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const played = lists.filter(l => record(l)?.last >= +today).length;
    // The daily target is the remaining due stages, or one stage to start a new day.
    const target = Math.max(1, played + due.filter(l => record(l).last < +today || !record(l).last).length);
    $("goal").max = target;
    $("goal").value = played;
    text("goalText", played + " / " + target + (target === 1 ? " stage" : " stages"));
    today.setDate(today.getDate() - 1);
    const streak = progress.streak?.last >= +today ? progress.streak.days : 0;
    text("streak", streak + (streak === 1 ? " day" : " days"));
    text("sbrStatus", percent + "% complete");
    if (surahs) {
      const quran = SoraCoins.progressOf(surahs);
      const stages = surahs.chapters.flatMap(c => c.lists);
      text("surahStatus", stages.filter(l => quran.lists[l.id]?.best >= 0.8).length + " / " + stages.length + " stages passed");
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
  const links = [...document.querySelectorAll(".resume-item[href], .resume-actions a[href]")].map(a =>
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
