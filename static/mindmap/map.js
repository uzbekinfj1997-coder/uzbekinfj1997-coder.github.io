/* The SBR mind map (window.SbrMap, from sbr_map.js): the whole syllabus as one tree, SBR > the exam and the syllabus areas > chapters >
   sections > points. Four views of the same tree:
   - the map, each branch opening to the right of its node; the compact map, the same with a section's points packed two or three to a row;
   - columns, one level each, as folders are browsed; a point's explanation in the last;
   - the sunburst, what's in the middle at the centre and its branches in rings round it, each as wide as the points under it: the whole syllabus
     on one screen;
   Branches open one at a time and are remembered; a node can be put in the middle (focus) with the path to it above; search finds any
   point and opens the way to it. A point from Studies links to its stage and shows whether that stage is passed or the card missed.
   Zoom: the buttons, + − 0 on the keyboard, Ctrl + the mouse wheel or a touchpad pinch, two fingers on a touch screen. */
"use strict";
(() => {
  const root = $("mm"), stage = $("mmStage"), crumbs = $("mmCrumbs"), results = $("mmResults"), search = $("mmSearch");
  const KEY = "sora.sbrMap.v1", tree = window.SbrMap;
  const VIEWS = ["map", "compact", "columns", "sunburst"];
  // every node by id, its parent and its syllabus area
  const byId = new Map(), parentOf = new Map();
  (function walk(n, p, area) {     // (an area's "a" is its letter; a sort's or a worked example's is its answer)
    const here = n.x === "area" ? n.a : area;
    byId.set(n.i, n); if (p) parentOf.set(n.i, p); n._area = here || "";
    for (const k of n.k || []) walk(k, n, here);
  })(tree, null, "");
  // open: the branches opened; focus: the one in the middle; view; cols: the way chosen down the columns; sb: the point picked in the sunburst
  let st = { open: [], focus: tree.i, view: "", cols: [], sb: null };
  try { st = { ...st, ...(JSON.parse(localStorage.getItem(KEY) || "{}") || {}) }; } catch { /* a fresh map */ }
  const open = new Set((st.open || []).filter((i) => byId.has(i)));
  if (!byId.has(st.focus)) st.focus = tree.i;
  if (!VIEWS.includes(st.view)) st.view = "";
  st.cols = (st.cols || []).filter((i) => byId.has(i));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ open: [...open], focus: st.focus, view: st.view, zooms, cols: st.cols, sb: st.sb })); } catch { /* storage full */ } };

  const settings = setupSettings(root, "sbr-map", [
    { key: "view", label: "View", type: "choice", default: "auto", options: [["auto", "Map on a big screen, Columns on a phone"], ["map", "Map"], ["compact", "Compact map"],
      ["columns", "Columns"], ["sunburst", "Sunburst"]] },
    { key: "size", label: "Text size", type: "choice", default: "normal", options: [["normal", "Normal"], ["large", "Large"]] },
    { key: "notes", label: "Show the explanation under a point", type: "toggle", default: true },
    { key: "practice", label: "Show traps and worked examples", type: "toggle", default: true },
  ], { onChange: () => { st.view = ""; render(); } });
  const S = settings.values;
  // Studies's progress (kept for everyone): stages passed, cards missed
  let sq = { lists: {}, miss: {} };
  try { sq = { lists: {}, miss: {}, ...(JSON.parse(localStorage.getItem("sora.studyQuest.v1") || "{}") || {}) }; } catch { /* not played yet */ }
  const passed = (id) => (sq.lists?.[id]?.best || 0) >= 0.8;

  const view = () => st.view || (VIEWS.includes(S.view) ? S.view : window.innerWidth < 760 ? "columns" : "map");
  const shown = (n) => S.practice || !["trap", "example"].includes(n.x);
  const kidsOf = (n) => (n.k || []).filter(shown);
  const branchKids = (n) => (n.x === "steps" ? [] : kidsOf(n));     // (a checklist's steps are part of it, not branches)
  const pathTo = (n) => { const p = []; for (let x = n; x; x = parentOf.get(x.i)) p.unshift(x); return p; };
  // an explanation laid out in parts, as in Studies: "Rule: … Applied: … Common mistake: …" each on its own line
  const PARTS = /(?=\b(?:Reference:|P\/L category:|Users:|Step \d+(?: \([^)]*\))?:|Rule:|Why:|Applied:|Ethics:|Also:|Common mistakes?:|Not part of it:))/;
  const LABEL = /^(Reference|P\/L category|Users|Step \d+(?: \([^)]*\))?|Rule|Why|Applied|Ethics|Also|Common mistakes?|Not part of it):\s*(.*)$/s;
  function why(text) {
    return el("div", { class: "mm-d" }, ...String(text).split(PARTS).map((x) => x.trim()).filter(Boolean).map((part) => {
      const m = part.match(LABEL);
      return m ? el("p", {}, el("b", {}, `${m[1]}: `), m[2]) : el("p", {}, part);
    }));
  }
  // what a node shows: its text; a trap says true or false, a sort or worked example its answer; Studies's marks
  function body(n) {
    const out = [];
    if (n.x === "trap") out.push(el("span", { class: `mm-tag ${n.v ? "true" : "false"}` }, n.v ? "True" : "False"));
    if (n.x === "example") out.push(el("span", { class: "mm-tag" }, "Example"));
    if (n.x === "steps") out.push(el("span", { class: "mm-tag" }, n.any ? "Checklist" : "Steps"));
    out.push(el("span", { class: "mm-t" }, n.t));
    if (n.x === "stage" && passed(n.s)) out.push(el("span", { class: "mm-tag ok" }, "✓ passed"));
    if (n.c && sq.miss?.[n.c]) out.push(el("span", { class: "mm-tag miss", title: "Missed in Studies" }, `missed ×${sq.miss[n.c]}`));
    if (n.a && (n.x === "sort" || n.x === "example")) out.push(el("span", { class: "mm-a" }, `→ ${n.a}`));
    return out;
  }
  const isOpen = (n) => n.i === st.focus || open.has(n.i);
  // the extra lines of an open point: its steps (for a steps card), the explanation, and links
  function details(n) {
    const out = [];
    if (n.x === "steps") out.push(el(n.any ? "ul" : "ol", { class: "mm-steps" }, ...n.k.map((s) => el("li", {}, s.t))));
    if (n.d && S.notes) out.push(why(n.d));
    const acts = [];
    if (n.s) acts.push(el("a", { href: `/study-quest/?stage=${encodeURIComponent(n.s)}` }, "Open in Studies ↗"));
    if (n.ch) acts.push(el("a", { href: `/study-quest/?chapter=${n.ch}` }, `Chapter ${n.ch} in Studies ↗`));
    if ((n.k || []).length && n.x !== "steps" && n.i !== st.focus) acts.push(el("button", { type: "button", onclick: (e) => { e.stopPropagation(); focusOn(n); } }, "Put in the middle"));
    if (acts.length) out.push(el("div", { class: "mm-acts" }, ...acts));
    return out;
  }
  function node(n) {
    const kids = branchKids(n), on = isOpen(n);
    const b = el("div", { class: `mm-node x-${n.x}`, "data-id": n.i, tabindex: "0", role: "button", "aria-expanded": String(on) }, ...body(n));
    if (kids.length) b.append(el("span", { class: "mm-count" }, on ? "−" : String(kids.length)));
    if (on && (!kids.length || n.d || n.s || n.ch)) b.append(...details(n));
    return { b, kids, on };
  }
  // the map: a node and, when open, its branches to the right; compact: each run of points (nothing under them) packed two or three to a row, the
  // branches between them as they are
  function mapBranch(n, compact = false) {
    const { b, kids, on } = node(n), wrap = el("div", { class: "mm-branch", "data-area": n._area }, b);
    if (on && kids.length) {
      const items = [], li = (k) => el("li", { "data-area": k._area }, mapBranch(k, compact));
      for (let i = 0; i < kids.length;) {
        let j = i; while (compact && j < kids.length && !branchKids(kids[j]).length) j++;
        if (j - i > 1) { const run = kids.slice(i, j); items.push(el("li", { "data-area": n._area }, el("div", { class: "mm-pack", style: `--cols: ${run.length > 12 ? 3 : 2}` }, ...run.map((k) => mapBranch(k, compact))))); i = j; }
        else items.push(li(kids[i++]));
      }
      wrap.append(el("ul", { class: "mm-kids" }, ...items));
    }
    return wrap;
  }

  // ---------- columns: what's in the middle, then each level along the way chosen, a column each; a point's explanation in the last ----------
  function columns(f) {
    const cols = [];
    let parent = f;
    for (let k = 0; ; k++) {
      const kids = branchKids(parent);
      if (!kids.length) break;
      const chosen = kids.find((c) => c.i === st.cols[k]);
      cols.push(el("div", { class: "mm-col", "data-area": parent._area }, el("div", { class: "mm-col-head" }, parent.t),
        ...kids.map((c) => { const under = branchKids(c).length;
          return el("button", { type: "button", class: `mm-ci x-${c.x}${c === chosen ? " on" : ""}`, "data-id": c.i, "data-col": String(k), "data-area": c._area },
            el("span", { class: "mm-ci-t" }, ...body(c)), under ? el("span", { class: "mm-count" }, `${under} ›`) : ""); })));
      if (!chosen) break;
      parent = chosen;
    }
    if (parent !== f && !branchKids(parent).length)     // a point chosen: all of it
      cols.push(el("div", { class: "mm-col mm-col-detail", "data-area": parent._area }, el("div", { class: "mm-col-head" }, "The point"),
        el("div", { class: `mm-node x-${parent.x}`, "data-id": parent.i }, ...body(parent), ...details(parent))));
    return el("div", { class: "mm-columns" }, ...cols);
  }

  // ---------- the sunburst: what's in the middle at the centre, its branches in rings round it, each as wide as the points under it ----------
  const RINGS = 4, NS = (() => { const d = document.createElement("div"); d.innerHTML = "<svg></svg>"; return d.firstChild.namespaceURI; })();     // (SVG's, as the page's own parser gives it)
  const AREA = { A: "var(--danger)", B: "var(--signal)", C: "var(--volt)", D: "var(--ember)", E: "var(--success)", F: "var(--warning)" };
  const sv = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
  function sunburst(f) {
    const R = 500, r0 = 84, ringW = (R - r0) / RINGS, memo = new Map();
    const weight = (n) => { if (!memo.has(n.i)) { const k = branchKids(n); memo.set(n.i, k.length ? k.reduce((s, c) => s + weight(c), 0) : 1); } return memo.get(n.i); };
    const pol = (r, a) => [+(r * Math.sin(a)).toFixed(2), +(-r * Math.cos(a)).toFixed(2)];     // a: clockwise from the top
    const arc = (r1, r2, a0, a1) => {
      if (a1 - a0 > 2 * Math.PI - 1e-4) a1 = a0 + 2 * Math.PI - 1e-4;     // (a whole ring: as nearly as an arc can be)
      const big = a1 - a0 > Math.PI ? 1 : 0, [x0, y0] = pol(r2, a0), [x1, y1] = pol(r2, a1), [x2, y2] = pol(r1, a1), [x3, y3] = pol(r1, a0);
      return `M${x0} ${y0}A${r2} ${r2} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r1} ${r1} 0 ${big} 0 ${x3} ${y3}Z`;
    };
    const svg = sv("svg", { viewBox: `${-R} ${-R} ${2 * R} ${2 * R}`, class: "mm-sb", role: "img", "aria-label": `The sunburst of ${f.t}` });
    (function ring(n, depth, a0, a1) {
      let a = a0;
      for (const k of branchKids(n)) {
        const b = a + ((a1 - a0) * weight(k)) / weight(n), r1 = r0 + (depth - 1) * ringW, r2 = r1 + ringW - 2;
        const cls = [`sb-d${depth}`, k.x === "stage" && passed(k.s) ? "sb-pass" : "", k.c && sq.miss?.[k.c] ? "sb-miss" : ""].filter(Boolean).join(" ");
        const g = sv("g", { "data-id": k.i, class: cls },
          sv("path", { d: arc(r1, r2, a, b), style: `fill: ${AREA[k._area] || "var(--line-strong)"}; fill-opacity: ${(0.86 - depth * 0.13).toFixed(2)}` }, sv("title", {}, k.t)));
        // a label where it fits: along the radius, read from the left on either side
        const mid = (a + b) / 2, rm = (r1 + r2) / 2, fs = [0, 22, 17, 14, 12][depth];
        if ((b - a) * rm > fs * 1.25) {
          const max = Math.max(3, Math.floor((r2 - r1 - 12) / (fs * 0.56))), text = k.t.length > max ? `${k.t.slice(0, max - 1)}…` : k.t;
          const [x, y] = pol(rm, mid), deg = (mid * 180) / Math.PI;
          g.append(sv("text", { x, y, "font-size": fs, transform: `rotate(${(mid > Math.PI ? deg + 90 : deg - 90).toFixed(1)} ${x} ${y})`, "text-anchor": "middle", "dominant-baseline": "central" }, text));
        }
        svg.append(g);
        if (depth < RINGS) ring(k, depth + 1, a, b);
        a = b;
      }
    })(f, 1, 0, 2 * Math.PI);
    // the centre: what's in the middle, its name in a few lines; a click on it goes up a level
    const words = f.t.split(/\s+/), lines = [];
    for (const w of words) { if (lines.length && (lines[lines.length - 1] + " " + w).length <= 14) lines[lines.length - 1] += ` ${w}`; else lines.push(w); }
    const shownLines = lines.slice(0, 4); if (lines.length > 4) shownLines[3] += "…";
    svg.append(sv("g", { class: `sb-centre${parentOf.get(f.i) ? " up" : ""}`, "data-centre": "1" }, sv("circle", { r: r0 - 4, style: `fill: ${AREA[f._area] || "var(--bg-300)"}` }),
      ...shownLines.map((t, k) => sv("text", { x: 0, y: (k - (shownLines.length - 1) / 2) * 19, "font-size": 16, "text-anchor": "middle", "dominant-baseline": "central" }, t)),
      sv("title", {}, parentOf.get(f.i) ? `${f.t}: click to go up a level` : f.t)));
    return el("div", { class: "mm-sunburst" }, el("div", { class: "mm-scroll" }, svg), el("div", { class: "mm-sb-info", id: "mmSbInfo" }, ...info(byId.get(st.sb) || f)));
  }
  // the panel beside the sunburst: the slice pointed at (or picked): where it is, what it says, how many points are under it
  function info(n, hint = "click its slice to put it in the middle") {
    const under = branchKids(n).length ? (function count(x) { const k = branchKids(x); return k.length ? k.reduce((s, c) => s + count(c), 0) : 1; })(n) : 0;
    return [el("small", {}, pathTo(n).slice(0, -1).map((x) => x.t).join(" › ") || " "), el("div", { class: `mm-node x-${n.x}`, "data-id": n.i }, ...body(n), ...details(n)),
      under ? el("small", {}, `${under} point${under === 1 ? "" : "s"} under it: ${hint}`) : ""];
  }
  const showInfo = (n, hint) => { const box = $("mmSbInfo"); if (box && n) box.replaceChildren(...info(n, hint)); };

  function render(found = null) {
    const f = byId.get(st.focus) || tree, path = pathTo(f), v = view();
    viewZoom(v);
    root.classList.toggle("mm-large", S.size === "large");
    root.dataset.view = v;
    root.querySelectorAll(".mm-views button").forEach((x) => x.classList.toggle("on", x.dataset.view === v));
    crumbs.replaceChildren(...path.flatMap((x, k) => [k ? el("span", {}, "›") : "",
      k === path.length - 1 ? el("b", {}, x.t) : el("button", { type: "button", onclick: () => focusOn(x) }, x.t)]),
      path.length > 1 ? el("button", { type: "button", onclick: () => focusOn(path[path.length - 2]) }, "↑ Up") : "");
    stage.replaceChildren(v === "map" ? el("div", { class: "mm-map" }, mapBranch(f))
      : v === "compact" ? el("div", { class: "mm-map mm-compact" }, mapBranch(f, true))
      : v === "columns" ? columns(f)
      : sunburst(f));
    if (found) {
      const t = stage.querySelector(`[data-id="${found}"]`);
      if (t) { t.classList.add("found"); t.scrollIntoView({ block: "center", inline: "center" }); setTimeout(() => t.classList.remove("found"), 2500); }
    }
    if (v === "columns") stage.scrollLeft = stage.scrollWidth;     // (the newest column in view)
    fitBox();
    save();
  }
  function focusOn(n) { st.focus = n.i; open.add(n.i); st.cols = []; st.sb = null; render(); stage.scrollTo(0, 0); }
  stage.addEventListener("click", (e) => {
    const v = view();
    if (e.target.closest("a, button:not(.mm-ci)")) return;
    if (v === "columns") {
      const c = e.target.closest(".mm-ci"); if (!c) return;
      st.cols = [...st.cols.slice(0, +c.dataset.col), c.dataset.id]; render(); return;
    }
    if (v === "sunburst") {
      if (e.target.closest("[data-centre]")) { const p = parentOf.get(st.focus); if (p) focusOn(p); return; }
      const g = e.target.closest("g[data-id]"); if (!g) return;
      const n = byId.get(g.dataset.id);
      if (branchKids(n).length) focusOn(n); else { st.sb = n.i; showInfo(n); save(); }
      return;
    }
    const b = e.target.closest(".mm-node"); if (!b) return;
    const n = byId.get(b.dataset.id); if (!n) return;
    if (n.i === st.focus) return;     // the branch in the middle stays open: the path above goes back up
    if (open.has(n.i)) open.delete(n.i); else open.add(n.i);
    render(n.i === st.focus ? null : n.i);
  });
  // the sunburst: what's under the pointer shown beside it; off it, back to the one picked (or what's in the middle)
  stage.addEventListener("mouseover", (e) => {
    const v = view();
    if (v === "sunburst") { const g = e.target.closest("g[data-id]"); showInfo(g ? byId.get(g.dataset.id) : e.target.closest(".mm-sb") ? byId.get(st.sb) || byId.get(st.focus) : null); }
  });
  stage.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("mm-node")) { e.preventDefault(); e.target.click(); } });
  root.querySelectorAll(".mm-views button").forEach((x) => x.addEventListener("click", () => { st.view = x.dataset.view; render(); }));
  $("mmClose").addEventListener("click", () => { open.clear(); st.focus = tree.i; st.cols = []; st.sb = null; render(); });

  const all = [...byId.values()].filter((n) => n !== tree);
  const textOf = (n) => `${n.t} ${n.a || ""} ${n.d || ""}`.toLowerCase();
  let timer = null;
  function find() {
    const words = search.value.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (!words.length) { results.hidden = true; return; }
    const hits = all.filter((n) => shown(n) && words.every((w) => textOf(n).includes(w)))
      .sort((a, b) => words.filter((w) => !b.t.toLowerCase().includes(w)).length - words.filter((w) => !a.t.toLowerCase().includes(w)).length);
    results.hidden = false;
    results.replaceChildren(el("small", {}, hits.length ? `${hits.length} found${hits.length > 40 ? ", the first 40" : ""}` : "Nothing found"),
      ...hits.slice(0, 40).map((n) => el("button", { type: "button", onclick: () => reveal(n) }, n.t, el("small", {}, pathTo(n).slice(1, -1).map((x) => x.t).join(" › ")))));
  }
  function reveal(n) {
    const path = pathTo(n), ch = path.find((x) => x.x === "chapter") || path[Math.min(1, path.length - 1)];
    const target = n.x === "step" ? parentOf.get(n.i) : n;     // (a step: its checklist)
    results.hidden = true;
    const v = view();
    st.focus = ch.i; st.sb = null; st.cols = [];
    if (v === "columns") { st.cols = pathTo(target).slice(path.indexOf(ch) + 1).map((x) => x.i); render(target.i); return; }
    if (v === "sunburst") { const p = parentOf.get(target.i); if (p && pathTo(p).length > path.indexOf(ch)) st.focus = p.i; st.sb = target.i; render(target.i); return; }
    for (const x of path.slice(path.indexOf(ch))) open.add(x.i);
    if (n.x === "step") open.add(target.i);
    render(target.i);
  }
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(find, 150); });
  search.addEventListener("keydown", (e) => { if (e.key === "Escape") { search.value = ""; results.hidden = true; } });
  document.addEventListener("keydown", (e) => { if (e.key === "/" && document.activeElement !== search) { e.preventDefault(); search.focus(); } });
  // zoom: whatever's in view drawn bigger or smaller, its scroll area with it; the point under the cursor (or between the fingers, or the middle of
  // the view for a button) stays where it is. Each view keeps its own (the sunburst full size while the map is zoomed out)
  const ZMIN = 0.05, zoomLabel = $("mmZoomReset");     // (small enough to see a whole area unfolded at once, as an overview to zoom into)
  const zmax = () => (view() === "sunburst" ? 8 : 2.5);
  const zclamp = (z) => Math.min(zmax(), Math.max(ZMIN, Math.round(z * 1000) / 1000));
  const zooms = st.zooms && typeof st.zooms === "object" ? st.zooms : st.zoom ? { map: st.zoom } : {};
  let zoom = 1, zoomOf = null;
  function viewZoom(v) {     // (a view's own zoom when it comes into view)
    if (v === zoomOf) return;
    zoomOf = v; zoom = zclamp(Number(zooms[v]) || 1); stage.style.setProperty("--mm-zoom", String(zoom)); zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  }
  const scroller = () => stage.querySelector(".mm-scroll") || stage;
  function setZoom(z, cx, cy) {
    const box = scroller();
    if (cx === undefined) { cx = box.clientWidth / 2; cy = box.clientHeight / 2; }
    z = zclamp(z);
    const k = z / zoom, x = (box.scrollLeft + cx) * k - cx, y = (box.scrollTop + cy) * k - cy;
    zoom = z; zooms[view()] = z; stage.style.setProperty("--mm-zoom", String(z)); zoomLabel.textContent = `${Math.round(z * 100)}%`;
    box.scrollLeft = x; box.scrollTop = y; save();
  }
  // a drawing in its own box fits it at 100%: as wide as the box, or as tall, whichever comes first
  function fitBox() {
    const box = stage.querySelector(".mm-scroll"), svg = box?.querySelector("svg"); if (!svg) return;
    const vb = svg.viewBox.baseVal, w = Math.max(100, Math.min(box.clientWidth - 2, ((box.clientHeight - 2) * vb.width) / vb.height));
    box.style.setProperty("--fitw", `${Math.floor(w)}px`);
  }
  window.addEventListener("resize", fitBox);
  function fit(wide = false) {     // everything that's open in view at once (no bigger than full size, no smaller than the least zoom); wide: as wide as
    // the view, scrolled down through. Measured at full size: a scroll area is never smaller than the view, so smaller sizes can't be read off it
    if (stage.querySelector(".mm-scroll")) { setZoom(1); scroller().scrollTo(0, 0); return; }
    stage.style.setProperty("--mm-zoom", "1");
    const w = stage.scrollWidth, h = stage.scrollHeight;
    stage.style.setProperty("--mm-zoom", String(zoom));
    setZoom(Math.min(1, (stage.clientWidth - 4) / w, wide ? Infinity : (stage.clientHeight - 4) / h)); stage.scrollTo(0, 0);
    // text doesn't shrink quite in step with the map (wrapping, minimum sizes): a few small steps down until it truly fits
    for (let i = 0; i < 12 && zoom > 0.05 && (stage.scrollWidth > stage.clientWidth + 2 || (!wide && stage.scrollHeight > stage.clientHeight + 2)); i++) setZoom(Math.max(0.05, zoom * 0.95));
  }
  $("mmZoomIn").addEventListener("click", () => setZoom(zoom * 1.2));
  $("mmZoomOut").addEventListener("click", () => setZoom(zoom / 1.2));
  zoomLabel.addEventListener("click", () => setZoom(1));
  $("mmZoomFit").addEventListener("click", () => fit());
  // unfold everything under what's in the middle (with SBR there, the whole syllabus): every branch opened (not each point's explanation, nor a
  // checklist's steps), then shown as wide as the view, to scroll down through (Fit then shows it all at once, as small as it must be)
  $("mmUnfold").addEventListener("click", () => {
    (function walk(n) { const kids = branchKids(n); if (!kids.length) return; open.add(n.i); kids.forEach(walk); })(byId.get(st.focus) || tree);
    render(); fit(true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")) return;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); setZoom(zoom * 1.2); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); setZoom(zoom / 1.2); }
    else if (e.key === "0") { e.preventDefault(); setZoom(1); }
  });
  stage.addEventListener("wheel", (e) => {     // Ctrl + the wheel, and a touchpad pinch (which comes as that): the map, not the page
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = scroller().getBoundingClientRect();
    setZoom(zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  let pinch = null;     // two fingers on a touch screen
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener("touchstart", (e) => { if (e.touches.length === 2) pinch = { d: gap(e.touches) || 1, z: zoom }; }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const r = scroller().getBoundingClientRect(), t = e.touches;
    setZoom((pinch.z * gap(t)) / pinch.d, (t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top);
  }, { passive: false });
  stage.addEventListener("touchend", (e) => { if (e.touches.length < 2) pinch = null; });
  matchMedia("(max-width: 759px)").addEventListener("change", () => {
    if (!st.view && !VIEWS.includes(S.view)) render();
  });
  setupFullscreen(root);
  window.SbrMapView = { render, reveal, focusOn, byId, setZoom, zoom: () => zoom, view, state: () => ({ ...st, open: [...open], zoom }) };   // for tests
  render();
})();
