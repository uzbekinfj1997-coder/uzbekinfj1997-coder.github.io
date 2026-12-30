// A copy of the games' progress on this computer. Every sora.* key in this browser goes to ~/.sora/backup when it changes.
// A browser without the mark below is new or was wiped: it takes back whatever the copy has before it may send anything,
// so an empty browser can never overwrite good progress. A browser with the mark never restores by itself, so a list or
// a game deliberately cleared stays cleared. Buttons: data-backup-save, data-backup-load; status text: data-backup-status.
(() => {
  const MARK = "sora.backup.synced", RESTORED = "sora.backup.restored", PREFIX = "sora.", API = "/api/backup";
  const NO_SERVER = window.SORA_STATIC === true;   // a website (Sora public, Aziza): progress only in the browser (and the backup file)
  const WAIT_MS = 2000, BEACON_LIMIT = 60000;   // browsers refuse larger bodies while a page is closing
  const JSON_HEADERS = { "Content-Type": "application/json" };
  let ready = false, sent = null, timer = null, keepStatus = false;
  let busy = false, retry = WAIT_MS;

  const tracked = (k) => String(k).startsWith(PREFIX) && k !== MARK;
  function snapshot() {     // on a website with several apps, only this app's keys (SoraApp, in base.html)
    const out = {}, keys = window.SoraApp ? window.SoraApp.keys() : Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const k of keys) if (tracked(k)) out[k] = localStorage.getItem(k);
    return out;
  }
  const stamp = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, "0"); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  function status(text, warn = false) {
    for (const s of document.querySelectorAll("[data-backup-status]")) { s.textContent = text; s.classList.toggle("backup-warn", warn); }
  }
  function warnFull() {
    if (document.getElementById("backupFull")) return;
    document.querySelector("main")?.prepend(el("div", { class: "msg error", id: "backupFull" },
      tr("This browser's storage is full, so your latest progress could not be saved. What was saved earlier is safe. Ask in Telegram how to free some space.")));
  }

  // ---------- notice every change, and a full browser, wherever a game saves ----------
  const setItem = Storage.prototype.setItem, removeItem = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) {
    try { setItem.call(this, k, v); } catch (e) { if (this === localStorage) warnFull(); throw e; }
    if (this === localStorage && tracked(k)) schedule();
  };
  Storage.prototype.removeItem = function (k) {
    removeItem.call(this, k);
    if (this === localStorage && tracked(k)) schedule();
  };

  // localStorage is the durable queue. Read it again on each attempt so newer
  // progress supersedes failed writes, including after a reload.
  function schedule(delay = WAIT_MS) {
    if (NO_SERVER || timer !== null) return;
    timer = setTimeout(() => { timer = null; sync(); }, delay);
  }

  async function sync(leaving = false) {
    if (NO_SERVER || busy) return;
    clearTimeout(timer);
    timer = null;
    busy = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    const signal = controller.signal;
    try {
      // Do not upload anything from a new browser until the restore check succeeds.
      if (!ready) {
        if (!localStorage.getItem(MARK)) {
          const saved = await api(API, { signal, cache: "no-store" });
          if (saved.data !== null && !validData(saved.data)) throw new Error("Invalid backup");
          const have = snapshot(), missing = Object.keys(saved.data || {}).filter((k) => !(k in have));
          for (const k of missing) setItem.call(localStorage, k, saved.data[k]);
          setItem.call(localStorage, MARK, "1");
          if (missing.length) {
            sessionStorage.setItem(RESTORED, String(saved.saved_at));
            location.reload();
            return;
          }
        }
        ready = true;
        retry = WAIT_MS;
        if (!leaving) return schedule();
      }
      const data = snapshot(), body = JSON.stringify({ data });
      if (body === sent) return;
      const keepalive = leaving && new Blob([body]).size < BEACON_LIMIT;
      const r = await api(API, { method: "POST", headers: JSON_HEADERS, body, keepalive, signal });
      if (!r.saved && Object.keys(data).length) throw new Error("Backup declined");
      sent = body;
      retry = WAIT_MS;
      if (r.saved && !keepStatus) status(`Your progress is kept in this browser and copied to this computer (last copy ${stamp(r.saved_at)}).`);
      keepStatus = false;
      if (JSON.stringify({ data: snapshot() }) !== sent) schedule(0);
    } catch (error) {
      if (error.name === "QuotaExceededError") warnFull();
      status("Your progress is kept in this browser. The backup will retry automatically.", true);
      // Even a failed response can follow a successful disk write.
      sent = null;
      clearTimeout(timer);
      timer = null;
      schedule(retry);
      retry = Math.min(retry * 2, 60000);
    } finally {
      clearTimeout(timeout);
      busy = false;
    }
  }

  const validData = (data) => data && typeof data === "object" && !Array.isArray(data) &&
    Object.entries(data).every(([k, v]) => tracked(k) && typeof v === "string");

  function start() {
    if (NO_SERVER) { status(tr("Your progress is kept in this browser. Now and then, save a backup file in Settings to keep it safe.")); return; }
    const restored = sessionStorage.getItem(RESTORED);
    if (restored) { keepStatus = true; sessionStorage.removeItem(RESTORED); status(`Your progress was restored from the copy on this computer (saved ${stamp(Number(restored))}).`); }
    window.addEventListener("online", () => sync());
    window.addEventListener("pagehide", () => sync(true));
    window.addEventListener("pageshow", (e) => { if (e.persisted) sync(); });
    document.addEventListener("visibilitychange", () => sync(document.hidden));
    sync();
  }

  // ---------- by hand: a file to keep somewhere safe, and restoring from one ----------
  function saveFile() {
    const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ saved_at: Date.now(), data: snapshot() })], { type: "application/json" })),
      download: `sora-progress-${stamp(Date.now()).split(" ")[0]}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function restoreFile(file) {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { parsed = null; }
    const data = parsed?.data;
    if (!validData(data) || !Object.keys(data).length) {
      return alert(tr("This is not a Sora progress file."));
    }
    const when = parsed.saved_at ? tr(" saved {when}", { when: stamp(parsed.saved_at) }) : "";
    if (!confirm(tr("Replace the progress in this browser with the copy{when}?", { when }))) return;
    // Keep the current progress recoverable if the imported file exceeds quota.
    const previous = snapshot(), mark = localStorage.getItem(MARK);
    function replace(values) {
      for (const k of Object.keys(snapshot())) removeItem.call(localStorage, k);
      for (const [k, v] of Object.entries(values)) setItem.call(localStorage, k, v);
    }
    try {
      replace(data);
      setItem.call(localStorage, MARK, "1");
    } catch {
      if (!mark) removeItem.call(localStorage, MARK);
      replace(previous);
      warnFull();
      return;
    }
    await sync(true);
    location.reload();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-backup-save]")) saveFile();
    if (e.target.closest("[data-backup-load]")) {
      const pick = el("input", { type: "file", accept: ".json,application/json" });
      pick.addEventListener("change", () => { if (pick.files[0]) restoreFile(pick.files[0]); });
      pick.click();
    }
  });

  start();
})();
