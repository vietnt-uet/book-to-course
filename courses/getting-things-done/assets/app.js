/* book-to-course runtime: renders window.COURSE (written by scripts/build_site.py).
 * Plain JS, no build step. Works from file:// (data is a <script>, not fetched).
 * Routes: #/ (home, pyramid) · #/m01 (module) · #/review · #/glossary · #/map
 */
(function () {
  "use strict";
  const C = window.COURSE;
  const KEY = "b2c:" + C.slug;
  const REVIEW_DAYS = [1, 3, 7, 14, 30];
  const modules = C.curriculum.modules;
  const $ = (sel, el = document) => el.querySelector(sel);
  const app = $("#app");

  /* ------------------------------------------------------------ state */
  const blank = () => ({ v: 1, blocks: {}, mastery: {}, notes: {}, checks: {}, assess: {}, misses: {}, review: {}, xp: 0, log: [] });
  let S = blank();
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* storage unavailable */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } updateTopProgress(); }
  function logEvent(kind, data) { S.log.push(Object.assign({ t: new Date().toISOString(), kind }, data)); if (S.log.length > 2000) S.log.shift(); }
  function markDone(key, xp = 5) { if (!S.blocks[key]) { S.blocks[key] = Date.now(); S.xp += xp; save(); const el = document.querySelector(`[data-key="${key}"] .done-mark`); if (el) el.textContent = "✓"; refreshSectionNav(); } }
  function miss(concepts) { (concepts || []).forEach(c => { S.misses[c] = (S.misses[c] || 0) + 1; }); }

  const isPassed = id => !!(S.mastery[id] && S.mastery[id].passed);
  const isUnlocked = i => i === 0 || isPassed(modules[i - 1].id);
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  function dueReviews() { return modules.filter(m => S.review[m.id] && S.review[m.id].due <= today()); }

  /* ------------------------------------------------------------ helpers */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function md(s) {
    // Light Markdown: paragraphs, "- " bullets, **bold**, *italic*, `code`, [text](url).
    const inline = t => esc(t)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return String(s || "").split(/\n{2,}/).map(par => {
      const lines = par.split("\n");
      if (lines.every(l => /^\s*[-*] /.test(l))) return "<ul>" + lines.map(l => "<li>" + inline(l.replace(/^\s*[-*] /, "")) + "</li>").join("") + "</ul>";
      return "<p>" + lines.map(inline).join("<br>") + "</p>";
    }).join("");
  }
  function plain(s) { return String(s || "").replace(/[*`#>]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"); }
  function h(tag, attrs = {}, html = "") {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (v != null) el.setAttribute(k, v);
    }
    if (html instanceof Node) el.appendChild(html); else if (html) el.innerHTML = html;
    return el;
  }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600); }
  let speaking = null;
  function speak(text, lang, btn) {
    if (!("speechSynthesis" in window)) { toast("Trình duyệt không hỗ trợ đọc to."); return; }
    speechSynthesis.cancel();
    if (speaking === btn) { btn.classList.remove("on"); speaking = null; return; }
    if (speaking) speaking.classList.remove("on");
    const u = new SpeechSynthesisUtterance(plain(text));
    u.lang = lang || "vi-VN"; u.rate = 1;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v;
    u.onend = () => { btn.classList.remove("on"); speaking = null; };
    btn.classList.add("on"); speaking = btn; speechSynthesis.speak(u);
  }
  let mermaidReady = false;
  function renderMermaid(root) {
    if (!window.mermaid) return;
    if (!mermaidReady) {
      const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
      mermaid.initialize({ startOnLoad: false, theme: dark ? "dark" : "neutral", securityLevel: "strict", fontFamily: "inherit" });
      mermaidReady = true;
    }
    const nodes = [...root.querySelectorAll(".mermaid:not([data-processed])")];
    if (nodes.length) mermaid.run({ nodes }).catch(err => console.warn("mermaid", err));
  }

  /* ------------------------------------------------------------ chrome */
  function updateTopProgress() {
    const done = modules.filter(m => isPassed(m.id)).length;
    const line = $("#progress-line"); if (line) line.style.width = (100 * done / modules.length) + "%";
  }
  function setActiveNav(route) { document.querySelectorAll(".topbar nav a").forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#/" + route)); }
  function refreshSectionNav() {
    document.querySelectorAll(".section-nav a").forEach(a => {
      const sec = document.getElementById(a.getAttribute("href").slice(1));
      if (!sec) return;
      const keys = [...sec.querySelectorAll("[data-key]")].map(b => b.dataset.key);
      a.classList.toggle("done", keys.length > 0 && keys.every(k => S.blocks[k]));
    });
  }

  /* ------------------------------------------------------------ home */
  function viewHome() {
    const done = modules.filter(m => isPassed(m.id)).length;
    const mins = modules.reduce((a, m) => a + m.minutes, 0);
    const due = dueReviews();
    const current = modules.findIndex((m, i) => isUnlocked(i) && !isPassed(m.id));
    app.innerHTML = "";
    app.appendChild(h("div", { class: "hero" }, `
      <p class="muted small">Khóa học từ sách · dành cho ${esc(C.curriculum.learner)}</p>
      <h1>${esc(C.curriculum.title)}</h1>
      <p class="muted">${modules.length} buổi · khoảng ${Math.round(mins / 60)} giờ · học từ nền móng lên đỉnh, mỗi tầng mở khi tầng dưới đạt ${Math.round(100 * (C.passScore || 0.8))}%.</p>`));
    app.appendChild(h("div", { class: "stats" }, `
      <div class="stat"><b>${done}/${modules.length}</b><span class="muted small">tầng đã vững</span></div>
      <div class="stat"><b>${S.xp}</b><span class="muted small">điểm kinh nghiệm</span></div>
      <div class="stat"><b>${due.length}</b><span class="muted small">bài ôn hôm nay</span></div>
      <div class="stat"><b>${Object.keys(S.notes).filter(k => S.notes[k]).length}</b><span class="muted small">ghi chú suy ngẫm</span></div>`));
    if (due.length) {
      app.appendChild(h("div", { class: "card" }, `<h3>🔁 Đến hạn ôn tập</h3><p class="muted small">Ôn ngắt quãng giúp nền móng không bị mòn.</p><a class="btn primary" href="#/review">Ôn ${due.length} tầng (≈${due.length * 5} phút)</a>`));
    }
    const pyr = h("div", { class: "pyramid", role: "list", "aria-label": "Kim tự tháp khóa học" });
    modules.forEach((m, i) => {
      const width = 100 - (i * (55 / Math.max(1, modules.length - 1)));
      const state = isPassed(m.id) ? "done" : (i === current ? "current" : (isUnlocked(i) ? "" : "locked"));
      const icon = state === "done" ? "✓" : state === "locked" ? "🔒" : state === "current" ? "▶" : "";
      pyr.appendChild(h("a", { class: "tier " + state, href: "#/" + m.id, role: "listitem", style: `--w:${width}` },
        `<span class="t-title">${icon} ${i + 1}. ${esc(m.title)}</span><span class="t-meta">${m.minutes}′</span>`));
    });
    app.appendChild(h("h2", {}, "Lộ trình"));
    app.appendChild(h("p", { class: "muted small" }, "Tầng dưới cùng là nền móng. Bấm vào một tầng để học."));
    app.appendChild(pyr);
    if (current >= 0) app.appendChild(h("div", { class: "row", style: "justify-content:center;margin-bottom:28px" }, `<a class="btn primary" href="#/${modules[current].id}">Tiếp tục: ${esc(modules[current].title)}</a>`));
    app.appendChild(h("div", { class: "card big-ideas" }, `<h3>💡 Những ý lớn của cuốn sách</h3><ol>${C.curriculum.big_ideas.map(b => "<li>" + md(b).replace(/^<p>|<\/p>$/g, "") + "</li>").join("")}</ol>`));
    if (C.curriculum.capstone) {
      const cap = C.curriculum.capstone, first = cap.description.split(/(?<=[.!?:])\s/)[0];
      app.appendChild(h("div", { class: "card" }, `<h3>🏗️ Dự án cuối khóa: ${esc(cap.title)}</h3>${md(first)}<details class="hint"><summary>Xem toàn bộ đề bài</summary>${md(cap.description)}</details>`));
    }
    const tools = h("div", { class: "card" }, `<h3>Tiến độ của bạn</h3><p class="muted small">Tiến độ lưu trong trình duyệt này. Xuất file để chuyển máy, hoặc để Claude đọc bằng <code>/course-feedback</code>.</p>`);
    const row = h("div", { class: "row" });
    row.appendChild(h("button", { class: "btn", onclick: exportProgress }, "⬇ Xuất tiến độ"));
    const file = h("input", { type: "file", accept: "application/json", style: "display:none", onchange: e => importProgress(e.target.files[0]) });
    row.appendChild(file);
    row.appendChild(h("button", { class: "btn", onclick: () => file.click() }, "⬆ Nhập tiến độ"));
    row.appendChild(h("button", { class: "btn ghost", onclick: () => { if (confirmReset()) { S = blank(); save(); route(); } } }, "Làm lại từ đầu"));
    tools.appendChild(row);
    app.appendChild(tools);
  }
  let resetArmed = 0;
  function confirmReset() { if (Date.now() - resetArmed < 4000) return true; resetArmed = Date.now(); toast("Bấm lần nữa trong 4 giây để xóa toàn bộ tiến độ."); return false; }
  function exportProgress() {
    const payload = { course: C.slug, title: C.curriculum.title, exported: new Date().toISOString(), state: S };
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })), download: "progress.json" });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function importProgress(f) {
    if (!f) return;
    f.text().then(t => { const p = JSON.parse(t); if (p.course !== C.slug) throw new Error("File thuộc khóa khác"); S = Object.assign(blank(), p.state); save(); toast("Đã nhập tiến độ."); route(); })
      .catch(e => toast("Không nhập được: " + e.message));
  }

  /* ------------------------------------------------------------ module */
  function viewModule(id, preview) {
    const i = modules.findIndex(m => m.id === id);
    if (i < 0) return viewHome();
    const m = modules[i], L = C.lessons[id];
    app.innerHTML = "";
    if (!isUnlocked(i) && !preview) {
      const prev = modules[i - 1];
      app.appendChild(h("div", { class: "card locked-note" }, `<h2>🔒 Tầng này chưa mở</h2>
        <p>Theo nguyên tắc kim tự tháp, hãy làm vững <a href="#/${prev.id}">${esc(prev.title)}</a> trước (đạt bài kiểm tra cuối buổi).</p>
        <p class="small muted">Bạn vẫn có thể xem trước, nhưng sẽ không tính điểm.</p><a class="btn" href="#/${id}/preview">Xem trước</a>`));
      return;
    }
    const head = h("div", { class: "module-head" }, `
      <p class="muted small">Tầng ${i + 1}/${modules.length} · ${m.minutes} phút${preview ? " · chế độ xem trước" : ""}</p>
      <h1>${esc(m.title)}</h1>`);
    app.appendChild(head);
    if (!L) { app.appendChild(h("div", { class: "card" }, "<p>Bài học cho tầng này chưa được tạo.</p>")); return; }
    app.appendChild(h("div", { class: "objectives" }, `<b>Sau buổi này bạn sẽ:</b><ul>${L.objectives.map(o => "<li>" + esc(o) + "</li>").join("")}</ul>`));
    const nav = h("nav", { class: "section-nav", "aria-label": "Các phần" });
    L.sections.forEach((s, si) => nav.appendChild(h("a", { href: `#sec-${si}`, onclick: e => { e.preventDefault(); document.getElementById("sec-" + si).scrollIntoView({ behavior: "smooth" }); } }, `${si + 1}. ${esc(s.title)}`)));
    app.appendChild(nav);
    L.sections.forEach((s, si) => {
      const sec = h("section", { class: "section", id: "sec-" + si });
      sec.appendChild(h("div", { class: "section-head" }, `<h2>${si + 1}. ${esc(s.title)}</h2><span class="mins">⏱ ${s.minutes}′</span>`));
      s.blocks.forEach((b, bi) => sec.appendChild(renderBlock(b, `${id}.${si}.${bi}`, { module: m, preview })));
      app.appendChild(sec);
    });
    const foot = h("div", { class: "module-foot" });
    foot.appendChild(i > 0 ? h("a", { class: "btn", href: "#/" + modules[i - 1].id }, "← Tầng trước") : h("span"));
    foot.appendChild(h("a", { class: "btn", href: "#/" }, "Kim tự tháp"));
    foot.appendChild(i < modules.length - 1 ? h("a", { class: "btn" + (isPassed(id) ? " primary" : ""), href: "#/" + modules[i + 1].id }, "Tầng tiếp →") : h("span"));
    app.appendChild(foot);
    renderMermaid(app);
    refreshSectionNav();
  }

  /* ------------------------------------------------------------ blocks */
  const LABELS = {
    hook: "Khởi động", text: "Đọc nhanh", story: "Câu chuyện", "concept-map": "Bản đồ khái niệm", "visual-explainer": "Minh họa từng bước",
    diagram: "Sơ đồ", flashcards: "Thẻ ghi nhớ", quiz: "Kiểm tra nhanh", "mastery-check": "Cổng thành thạo", "sort-match": "Phân loại",
    scenario: "Tình huống", "self-assess": "Tự đánh giá", reflect: "Suy ngẫm", mission: "Nhiệm vụ tuần này", audio: "Nghe",
    "code-lab": "Code lab", "debug-challenge": "Tìm lỗi", glossary: "Thuật ngữ", recap: "Mang theo"
  };
  const SPEAKABLE = { hook: b => b.question + ". " + (b.text || ""), text: b => b.text, story: b => b.text + " " + (b.moral || ""), recap: b => b.takeaways.join(". "), audio: b => b.text };

  function renderBlock(b, key, ctx) {
    const el = h("article", { class: "block b-" + b.type, "data-key": key });
    const label = h("div", { class: "block-label" }, `<span>${LABELS[b.type] || b.type}</span>${b.generated_example ? '<span class="gen-tag" title="Ví dụ minh họa viết cho bạn, không có trong sách">ví dụ minh họa</span>' : ""}<span class="spacer"></span>`);
    if (SPEAKABLE[b.type]) {
      label.appendChild(h("button", { class: "speak", title: "Đọc to", onclick: e => speak(SPEAKABLE[b.type](b), b.lang, e.currentTarget) }, "🔊 Nghe"));
    }
    label.appendChild(h("span", { class: "done-mark", "aria-label": "đã xong" }, S.blocks[key] ? "✓" : ""));
    el.appendChild(label);
    if (b.title) el.appendChild(h("h3", {}, esc(b.title)));
    const body = h("div", { class: "body" });
    el.appendChild(body);
    (R[b.type] || R.unknown)(b, body, key, ctx);
    if (b.source) el.appendChild(h("div", { class: "source" }, `📖 Sách, chương ${esc(b.source.chapter)}${b.source.page ? ", tr. " + esc(b.source.page) : ""}${b.source.excerpt ? ": “" + esc(b.source.excerpt) + "”" : ""}`));
    return el;
  }

  // Passive blocks count as done once they have been on screen for a moment.
  const seen = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { const k = e.target.dataset.key; e.target._t = setTimeout(() => markDone(k, 2), 2500); }
    else clearTimeout(e.target._t);
  }), { threshold: 0.6 });
  function passive(body, key) { requestAnimationFrame(() => seen.observe(body.closest("[data-key]"))); }

  const R = {};
  R.unknown = (b, body) => { body.innerHTML = `<p class="muted">Khối “${esc(b.type)}” chưa được hỗ trợ.</p>`; };
  R.hook = (b, body, key) => { body.innerHTML = `<div class="q">${esc(b.question)}</div>${b.text ? md(b.text) : ""}`; passive(body, key); };
  R.text = (b, body, key) => { body.innerHTML = md(b.text); passive(body, key); };
  R.story = (b, body, key) => { body.innerHTML = md(b.text) + (b.moral ? `<div class="moral">💡 ${md(b.moral)}</div>` : ""); passive(body, key); };
  R.audio = (b, body, key) => {
    body.appendChild(h("button", { class: "btn primary", onclick: e => { speak(b.text, b.lang, e.currentTarget); markDone(key); } }, "▶ Nghe đoạn này"));
    body.appendChild(h("details", { class: "hint" }, `<summary>Xem lời</summary>${md(b.text)}`));
  };
  R.recap = (b, body, key) => { body.innerHTML = `<ol>${b.takeaways.map(t => "<li>" + md(t).replace(/^<p>|<\/p>$/g, "") + "</li>").join("")}</ol>`; passive(body, key); };
  R.glossary = (b, body, key) => {
    body.innerHTML = `<dl class="gl">${b.terms.map(t => `<dt>${esc(t.en)}<small>${esc(t.vi)}</small></dt><dd>${md(t.definition)}</dd>`).join("")}</dl>`; passive(body, key);
  };
  R.diagram = (b, body, key) => {
    body.appendChild(h("div", { class: "mermaid-box" }, h("pre", { class: "mermaid" }, esc(b.mermaid))));
    if (b.caption) body.appendChild(h("div", { class: "caption" }, md(b.caption)));
    passive(body, key);
  };

  R["visual-explainer"] = (b, body, key) => {
    let i = 0;
    const wrap = h("div", { class: "stepper" }), dots = h("div", { class: "dots" }), pane = h("div", { class: "pane" });
    const prev = h("button", { class: "btn", onclick: () => go(i - 1) }, "← Trước"), next = h("button", { class: "btn primary", onclick: () => go(i + 1) }, "Tiếp →");
    b.steps.forEach((_, j) => dots.appendChild(h("button", { class: "dot", "aria-label": "Bước " + (j + 1), onclick: () => go(j) })));
    function go(j) {
      i = Math.max(0, Math.min(b.steps.length - 1, j));
      const s = b.steps[i];
      pane.innerHTML = `<p class="muted small">Bước ${i + 1}/${b.steps.length}</p><h4 style="margin:.2em 0 .5em">${esc(s.title)}</h4>${md(s.text)}`;
      if (s.mermaid) pane.appendChild(h("div", { class: "mermaid-box" }, h("pre", { class: "mermaid" }, esc(s.mermaid))));
      if (s.code) pane.appendChild(h("pre", { class: "code" }, esc(s.code)));
      [...dots.children].forEach((d, k) => d.classList.toggle("on", k <= i));
      prev.disabled = i === 0; next.textContent = i === b.steps.length - 1 ? "Xong ✓" : "Tiếp →";
      if (i === b.steps.length - 1) { next.onclick = () => markDone(key); } else next.onclick = () => go(i + 1);
      renderMermaid(pane);
    }
    wrap.append(dots, pane, h("div", { class: "row" }, ""));
    wrap.lastChild.append(prev, next);
    body.appendChild(wrap); go(0);
  };

  R["concept-map"] = (b, body, key) => {
    // Layered layout: depth = longest path from a root along edges (from -> to).
    const ids = b.nodes.map(n => n.id), depth = Object.fromEntries(ids.map(i => [i, 0]));
    for (let k = 0; k < ids.length; k++) b.edges.forEach(e => { if (depth[e.from] != null && depth[e.to] != null && depth[e.to] < depth[e.from] + 1) depth[e.to] = Math.min(depth[e.from] + 1, ids.length); });
    const layers = {}; ids.forEach(i => (layers[depth[i]] = layers[depth[i]] || []).push(i));
    const L = Object.keys(layers).map(Number).sort((a, b) => a - b);
    const W = 760, rowH = 96, nodeW = 150, nodeH = 44, H = L.length * rowH + 20, pos = {};
    L.forEach((d, r) => layers[d].forEach((id, j, arr) => { pos[id] = { x: (W / (arr.length + 1)) * (j + 1), y: 30 + r * rowH }; }));
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("role", "img");
    svg.innerHTML = `<defs><marker id="arr-${key}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>`;
    svg.style.color = "var(--muted)";
    b.edges.forEach(e => {
      const a = pos[e.from], c = pos[e.to]; if (!a || !c) return;
      const y1 = a.y + nodeH / 2, y2 = c.y - nodeH / 2 - 2, my = (y1 + y2) / 2;
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", c.y > a.y ? `M${a.x},${y1} C${a.x},${my} ${c.x},${my} ${c.x},${y2}` : `M${a.x + nodeW / 2},${a.y} L${c.x - nodeW / 2},${c.y}`);
      p.setAttribute("class", "edge"); p.setAttribute("marker-end", `url(#arr-${key})`); svg.appendChild(p);
      if (e.label) { const t = document.createElementNS(NS, "text"); t.setAttribute("x", (a.x + c.x) / 2 + 4); t.setAttribute("y", my); t.setAttribute("class", "edge-label"); t.textContent = e.label; svg.appendChild(t); }
    });
    const detail = h("div", { class: "cmap-detail" }, '<span class="muted small">Bấm vào một khái niệm để xem giải thích.</span>');
    const opened = new Set();
    b.nodes.forEach(n => {
      const g = document.createElementNS(NS, "g"); g.setAttribute("class", "node"); g.setAttribute("tabindex", "0");
      const p = pos[n.id];
      const label = n.label.length > 22 ? n.label.slice(0, 21) + "…" : n.label;
      g.innerHTML = `<rect x="${p.x - nodeW / 2}" y="${p.y - nodeH / 2}" width="${nodeW}" height="${nodeH}"></rect><text x="${p.x}" y="${p.y + 4}" text-anchor="middle">${esc(label)}</text>`;
      const show = () => { svg.querySelectorAll(".node").forEach(x => x.classList.remove("sel")); g.classList.add("sel"); detail.innerHTML = `<b>${esc(n.label)}</b>${md(n.detail)}`; opened.add(n.id); if (opened.size >= Math.min(3, b.nodes.length)) markDone(key); };
      g.addEventListener("click", show); g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
      svg.appendChild(g);
    });
    body.appendChild(h("div", { class: "cmap" }, svg)); body.appendChild(detail);
  };

  R.flashcards = (b, body, key) => {
    let deck = b.cards.map((c, i) => i), pos = 0, known = 0;
    const card = h("div", { class: "fc" }), wrap = h("div", { class: "fc-wrap" }, card), info = h("span", { class: "muted small" });
    const bar = h("div", { class: "fc-bar" });
    const again = h("button", { class: "btn", onclick: () => answer(false) }, "↺ Chưa nhớ"), got = h("button", { class: "btn primary", onclick: () => answer(true) }, "✓ Đã nhớ");
    card.addEventListener("click", () => card.classList.toggle("flip"));
    function show() {
      if (pos >= deck.length) { card.classList.remove("flip"); card.innerHTML = `<div class="face front">🎉 Xong bộ thẻ: nhớ ${known}/${b.cards.length} ngay lần đầu.</div>`; info.textContent = ""; again.disabled = got.disabled = true; markDone(key); return; }
      const c = b.cards[deck[pos]];
      card.classList.remove("flip");
      card.innerHTML = `<div class="face front">${md(c.front)}</div><div class="face back">${md(c.back)}</div>`;
      info.textContent = `Thẻ ${pos + 1}/${deck.length} · bấm thẻ để lật`;
    }
    function answer(ok) { if (ok && deck[pos] < b.cards.length && !answer.seen.has(deck[pos])) known++; answer.seen.add(deck[pos]); if (!ok) deck.push(deck[pos]); pos++; show(); }
    answer.seen = new Set();
    bar.append(info, h("div", { class: "row" })); bar.lastChild.append(again, got);
    body.append(wrap, bar); show();
  };

  function renderQuestions(b, body, ctx, onAnswer) {
    const qs = b.questions.map(q => Object.assign({}, q, { options: shuffle(q.options) }));
    qs.forEach((q, qi) => {
      const box = h("div", { class: "q" }, `<div class="prompt">${qi + 1}. ${md(q.prompt).replace(/^<p>|<\/p>$/g, "")}</div>`);
      if (q.code) box.appendChild(h("pre", { class: "code" }, esc(q.code)));
      const fb = h("div");
      q.options.forEach(o => box.appendChild(h("button", { class: "opt", onclick: e => onAnswer(q, o, box, fb, e.currentTarget) }, md(o.text).replace(/^<p>|<\/p>$/g, ""))));
      box.appendChild(fb); body.appendChild(box);
    });
    return qs;
  }

  R.quiz = (b, body, key, ctx) => {
    let answered = 0, right = 0;
    renderQuestions(b, body, ctx, (q, o, box, fb, btn) => {
      box.querySelectorAll(".opt").forEach(x => x.disabled = true);
      btn.classList.add(o.correct ? "right" : "wrong");
      const correct = q.options.find(x => x.correct);
      box.querySelectorAll(".opt").forEach((x, i) => { if (q.options[i].correct) x.classList.add("right"); });
      fb.innerHTML = `<div class="explain">${o.correct ? "✅ " : "❌ "}${md(o.explain)}${!o.correct && correct ? `<div class="muted small">Đáp án đúng: ${md(correct.explain)}</div>` : ""}</div>`;
      answered++; if (o.correct) right++; else miss(b.concepts);
      logEvent("quiz", { key, ok: o.correct });
      if (answered === b.questions.length) { markDone(key, 5 + right * 2); save(); }
    });
  };

  R["mastery-check"] = (b, body, key, ctx) => {
    const mid = ctx.module.id, pass = b.pass_score || C.passScore || 0.8;
    const prior = S.mastery[mid];
    body.appendChild(h("p", { class: "muted small" }, `Đạt ${Math.round(pass * 100)}% để mở tầng tiếp theo. ${prior ? `Lần gần nhất: ${Math.round(prior.score * 100)}%${prior.passed ? " ✓" : ""}.` : ""}`));
    const qwrap = h("div"); body.appendChild(qwrap);
    let picks;
    function build() {
      qwrap.innerHTML = ""; picks = new Map();
      const qs = renderQuestions(b, qwrap, ctx, (q, o, box, fb, btn) => {
        box.querySelectorAll(".opt").forEach(x => x.classList.remove("sel")); btn.classList.add("sel"); picks.set(q, o);
        submit.disabled = picks.size < qs.length;
      });
      const submit = h("button", { class: "btn primary", disabled: "", onclick: () => grade(qs) }, "Nộp bài");
      qwrap.appendChild(submit);
    }
    function grade(qs) {
      let right = 0; const weak = new Set();
      qwrap.querySelectorAll(".q").forEach((box, i) => {
        const q = qs[i], o = picks.get(q), btns = box.querySelectorAll(".opt");
        btns.forEach((x, k) => { x.disabled = true; if (q.options[k].correct) x.classList.add("right"); else if (q.options[k] === o) x.classList.add("wrong"); });
        box.lastChild.innerHTML = `<div class="explain">${md(o.explain)}</div>`;
        if (o.correct) right++; else (b.concepts || ctx.module.concepts).forEach(c => weak.add(c));
      });
      const score = right / qs.length, passed = score >= pass;
      logEvent("mastery", { module: mid, score, preview: !!ctx.preview });
      if (!ctx.preview) {
        S.mastery[mid] = { score, passed: passed || isPassed(mid), at: new Date().toISOString(), tries: ((S.mastery[mid] || {}).tries || 0) + 1 };
        if (passed && !S.review[mid]) S.review[mid] = { step: 0, due: addDays(today(), REVIEW_DAYS[0]) };
        if (!passed) miss([...weak]);
        if (passed) markDone(key, 50);
        save();
      }
      const res = h("div", { class: "score " + (passed ? "pass" : "fail") }, passed ? `🎉 ${Math.round(score * 100)}%: tầng này đã vững. Tầng tiếp theo đã mở!` : `${Math.round(score * 100)}%: chưa đạt ${Math.round(pass * 100)}%. Xem lại phần giải thích rồi làm lại nhé.`);
      qwrap.appendChild(res);
      qwrap.appendChild(h("button", { class: "btn", onclick: build }, "↺ Làm lại (đảo câu trả lời)"));
      qwrap.querySelector(".btn.primary").remove();
      res.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    build();
  };

  R["sort-match"] = (b, body, key) => {
    if (b.instruction) body.appendChild(h("p", {}, md(b.instruction)));
    const list = h("div"); body.appendChild(list);
    const check = h("button", { class: "btn primary" }, "Kiểm tra"), result = h("span", { class: "muted small" });
    let order;
    if (b.mode === "order") {
      order = shuffle(b.items.map((t, i) => i));
      if (order.every((v, i) => v === i) && order.length > 1) order.reverse();
      const draw = () => {
        list.innerHTML = "";
        order.forEach((idx, pos) => {
          const row = h("div", { class: "sm-item" }, `<span>${md(typeof b.items[idx] === "string" ? b.items[idx] : b.items[idx].text).replace(/^<p>|<\/p>$/g, "")}</span>`);
          const ar = h("span", { class: "arrows row" });
          ar.append(h("button", { "aria-label": "Lên", onclick: () => { if (pos > 0) { [order[pos - 1], order[pos]] = [order[pos], order[pos - 1]]; draw(); } } }, "↑"),
            h("button", { "aria-label": "Xuống", onclick: () => { if (pos < order.length - 1) { [order[pos + 1], order[pos]] = [order[pos], order[pos + 1]]; draw(); } } }, "↓"));
          row.appendChild(ar); list.appendChild(row);
        });
      };
      draw();
      check.onclick = () => { let ok = 0; [...list.children].forEach((row, pos) => { const good = order[pos] === pos; ok += good; row.className = "sm-item " + (good ? "right" : "wrong"); }); report(ok, order.length); };
    } else {
      const items = shuffle(b.items.map((it, i) => ({ it, i })));
      const choices = b.mode === "sort" ? b.categories : shuffle(b.items.map(x => x.right));
      items.forEach(({ it }) => {
        const sel = h("select", {}, `<option value="">Chọn…</option>` + choices.map(c => `<option>${esc(c)}</option>`).join(""));
        const row = h("div", { class: "sm-item" }, `<span>${md(b.mode === "sort" ? it.text : it.left).replace(/^<p>|<\/p>$/g, "")}</span>`);
        row.appendChild(sel); row._it = it; list.appendChild(row);
      });
      check.onclick = () => { let ok = 0; [...list.children].forEach(row => { const want = b.mode === "sort" ? row._it.answer : row._it.right; const good = row.querySelector("select").value === want; ok += good; row.className = "sm-item " + (good ? "right" : "wrong"); }); report(ok, items.length); };
    }
    function report(ok, n) { result.textContent = `Đúng ${ok}/${n}` + (ok === n ? " 🎉" : ": sửa các ô đỏ rồi kiểm tra lại."); if (ok === n) markDone(key, 8); else { miss(b.concepts); save(); } }
    body.appendChild(h("div", { class: "row", style: "margin-top:10px" })); body.lastChild.append(check, result);
  };

  R.scenario = (b, body, key) => {
    let path = [];
    const box = h("div"); body.appendChild(box);
    function go(id, feedback) {
      const n = b.nodes[id]; if (!n) { box.innerHTML = `<p class="muted">Thiếu nút “${esc(id)}”.</p>`; return; }
      path.push(id); box.innerHTML = "";
      if (b.intro && path.length === 1) box.appendChild(h("div", { class: "muted" }, md(b.intro)));
      if (feedback) box.appendChild(h("div", { class: "sc-feedback" }, md(feedback)));
      box.appendChild(h("div", { class: "sc-text" }, md(n.text)));
      if (n.choices && n.choices.length) n.choices.forEach(c => box.appendChild(h("button", { class: "sc-choice", onclick: () => go(c.next, c.feedback) }, md(c.text).replace(/^<p>|<\/p>$/g, ""))));
      else {
        const o = n.outcome || "ok";
        box.appendChild(h("div", { class: "sc-outcome " + o }, { good: "✅ Kết cục tốt", ok: "⚠️ Tạm ổn, nhưng còn rủi ro", bad: "❌ Kết cục xấu" }[o]));
        box.appendChild(h("button", { class: "btn", onclick: () => { path = []; go(b.start); } }, "↺ Chơi lại, thử lựa chọn khác"));
        logEvent("scenario", { key, outcome: o, path: path.slice() });
        if (o === "good") markDone(key, 10); else { miss(b.concepts); save(); }
      }
    }
    go(b.start);
  };

  R["self-assess"] = (b, body, key) => {
    const scale = b.scale || ["1", "2", "3", "4", "5"];
    const vals = S.assess[key] || {};
    const out = h("div", { class: "explain", style: "margin-top:10px" });
    body.appendChild(h("p", { class: "muted small" }, `Thang: ${scale.map((s, i) => `${i + 1} = ${esc(s)}`).join(" · ")}`));
    b.statements.forEach((st, i) => {
      const row = h("div", { class: "sa-row" }, `<span>${md(st).replace(/^<p>|<\/p>$/g, "")}</span>`);
      const sc = h("div", { class: "sa-scale" });
      scale.forEach((_, v) => sc.appendChild(h("button", { class: vals[i] === v + 1 ? "on" : "", title: scale[v], onclick: e => { vals[i] = v + 1; S.assess[key] = vals; [...sc.children].forEach((x, k) => x.classList.toggle("on", k === v)); summary(); save(); } }, String(v + 1))));
      row.appendChild(sc); body.appendChild(row);
    });
    function summary() {
      const n = Object.keys(vals).length; if (!n) { out.style.display = "none"; return; }
      out.style.display = "";
      const avg = Object.values(vals).reduce((a, b) => a + b, 0) / n;
      out.innerHTML = `Điểm trung bình: <b>${avg.toFixed(1)}/${scale.length}</b> (${n}/${b.statements.length} câu)${b.interpretation ? md(b.interpretation) : ""}`;
      if (n === b.statements.length) markDone(key, 5);
    }
    body.appendChild(out); summary();
  };

  R.reflect = (b, body, key) => {
    b.prompts.forEach((p, i) => {
      const k = key + "." + i, st = h("div", { class: "saved" });
      const ta = h("textarea", { class: "reflect", placeholder: "Viết vài dòng… (tự lưu)" });
      ta.value = S.notes[k] || "";
      let t; ta.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { S.notes[k] = ta.value; if (ta.value.trim().length > 20) markDone(key, 8); save(); st.textContent = "Đã lưu"; setTimeout(() => st.textContent = "", 1500); }, 500); });
      body.append(h("p", { style: "margin-top:10px" }, "✍️ " + md(p).replace(/^<p>|<\/p>$/g, "")), ta, st);
    });
  };

  R.mission = (b, body, key) => {
    const st = S.checks[key] || (S.checks[key] = { started: null, done: [] });
    body.appendChild(h("p", { class: "goal" }, "🎯 " + md(b.goal).replace(/^<p>|<\/p>$/g, "")));
    if (b.days) body.appendChild(h("p", { class: "muted small" }, st.started ? `Bắt đầu ${st.started} · hạn ${addDays(st.started, b.days)}` : `Thời hạn gợi ý: ${b.days} ngày kể từ khi bắt đầu.`));
    b.steps.forEach((s, i) => {
      const cb = h("input", { type: "checkbox" }); cb.checked = !!st.done[i];
      cb.addEventListener("change", () => { st.done[i] = cb.checked; if (!st.started) st.started = today(); if (b.steps.every((_, k) => st.done[k])) { markDone(key, 30); toast("Nhiệm vụ hoàn thành! +30 XP"); } save(); });
      const lab = h("label", { class: "check" }); lab.append(cb, h("span", {}, md(s).replace(/^<p>|<\/p>$/g, ""))); body.appendChild(lab);
    });
    if (b.evidence) body.appendChild(h("p", { class: "muted small" }, "Bằng chứng hoàn thành: " + md(b.evidence).replace(/^<p>|<\/p>$/g, "")));
    const k = key + ".note", ta = h("textarea", { class: "reflect", placeholder: "Ghi lại kết quả, khó khăn, điều học được khi làm nhiệm vụ…" });
    ta.value = S.notes[k] || ""; ta.addEventListener("change", () => { S.notes[k] = ta.value; save(); });
    body.appendChild(ta);
  };

  R["code-lab"] = (b, body, key) => {
    body.appendChild(h("div", {}, md(b.task)));
    const ed = h("textarea", { class: "code-edit", spellcheck: "false", "aria-label": "Trình soạn code" }); ed.value = S.notes[key + ".code"] || b.code;
    ed.addEventListener("keydown", e => { if (e.key === "Tab") { e.preventDefault(); const s = ed.selectionStart; ed.setRangeText("  ", s, ed.selectionEnd, "end"); } });
    ed.addEventListener("change", () => { S.notes[key + ".code"] = ed.value; save(); });
    body.appendChild(ed);
    const runnable = /^(js|javascript|node)$/i.test(b.language);
    const out = h("div", { class: "console" }, runnable ? '<span class="muted">Kết quả sẽ hiện ở đây.</span>' : "");
    const row = h("div", { class: "row" });
    if (runnable) {
      row.appendChild(h("button", { class: "btn primary", onclick: () => run() }, "▶ Chạy"));
    } else {
      out.innerHTML = `<span class="muted">Ngôn ngữ ${esc(b.language)}: chạy trên máy của bạn${b.run_locally ? ":" : "."}</span>${b.run_locally ? `<pre class="code">${esc(b.run_locally)}</pre>` : ""}`;
      row.appendChild(h("button", { class: "btn primary", onclick: () => { navigator.clipboard && navigator.clipboard.writeText(ed.value); toast("Đã chép code."); } }, "⧉ Chép code"));
      row.appendChild(h("button", { class: "btn", onclick: () => { markDone(key, 15); toast("Đã ghi nhận hoàn thành."); } }, "✓ Tôi đã làm xong"));
    }
    row.appendChild(h("button", { class: "btn ghost", onclick: () => { ed.value = b.code; S.notes[key + ".code"] = ""; save(); } }, "↺ Khôi phục"));
    body.appendChild(row);
    if (b.hint) body.appendChild(h("details", { class: "hint" }, `<summary>💡 Gợi ý</summary>${md(b.hint)}`));
    if (b.solution) body.appendChild(h("details", { class: "hint" }, `<summary>👀 Lời giải</summary><pre class="code">${esc(b.solution)}</pre>`));
    body.appendChild(out);
    function run() {
      const lines = [];
      const fake = { log: (...a) => lines.push(a.map(x => typeof x === "object" ? JSON.stringify(x) : String(x)).join(" ")), error: (...a) => lines.push("Error: " + a.join(" ")), warn: (...a) => lines.push("Warn: " + a.join(" ")) };
      const env = (b.env && typeof b.env === "object") ? b.env : {};
      out.className = "console";
      try {
        new Function("console", "process", ed.value)(fake, { env: Object.assign({}, env), argv: [], exit: () => { } });
        const text = lines.join("\n");
        out.textContent = text || "(không có output)";
        if (b.expected_output != null) {
          const ok = text.trim() === String(b.expected_output).trim();
          out.className = "console " + (ok ? "ok" : "err");
          out.textContent += ok ? "\n\n✅ Đúng kết quả mong đợi!" : `\n\n❌ Chưa khớp. Mong đợi:\n${b.expected_output}`;
          if (ok) markDone(key, 15); else { miss(b.concepts); save(); }
        } else markDone(key, 10);
      } catch (e) { out.className = "console err"; out.textContent = (lines.length ? lines.join("\n") + "\n" : "") + "💥 " + e.name + ": " + e.message; }
    }
  };

  R["debug-challenge"] = (b, body, key) => {
    body.appendChild(h("p", {}, md(b.instruction || `Bấm vào những dòng bạn nghĩ có lỗi (có ${b.bugs.length} lỗi), rồi bấm Kiểm tra.`)));
    const lines = b.code.replace(/\n$/, "").split("\n"), flags = new Set();
    const box = h("div", { class: "dbg", role: "list" });
    lines.forEach((l, i) => {
      const ln = h("div", { class: "ln", role: "listitem", tabindex: "0" }, `<span class="n">${i + 1}</span><span>${esc(l) || " "}</span>`);
      const tog = () => { if (box.dataset.done) return; flags.has(i + 1) ? flags.delete(i + 1) : flags.add(i + 1); ln.classList.toggle("flag"); };
      ln.addEventListener("click", tog); ln.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog(); } });
      box.appendChild(ln);
    });
    const res = h("div");
    const check = h("button", { class: "btn primary", onclick: () => {
      box.dataset.done = "1"; const bugLines = new Set(b.bugs.map(x => x.line)); let hit = 0;
      [...box.children].forEach((ln, i) => { const n = i + 1; ln.classList.remove("flag"); if (bugLines.has(n)) { ln.classList.add(flags.has(n) ? "hit" : "miss"); hit += flags.has(n); } else if (flags.has(n)) ln.classList.add("false"); });
      res.innerHTML = `<div class="score ${hit === b.bugs.length ? "pass" : "fail"}">Tìm được ${hit}/${b.bugs.length} lỗi</div>` + b.bugs.map(x => `<div class="explain"><b>Dòng ${x.line}:</b> ${md(x.explain)}</div>`).join("");
      check.disabled = true; if (hit === b.bugs.length) markDone(key, 15); else { miss(b.concepts); save(); markDone(key, 5); }
    } }, "Kiểm tra");
    body.append(box, h("div", { class: "row" }, check), res);
  };

  /* ------------------------------------------------------------ review (spaced repetition) */
  function viewReview() {
    const due = dueReviews();
    app.innerHTML = "<h1>🔁 Ôn tập ngắt quãng</h1>";
    if (!due.length) { app.appendChild(h("div", { class: "card" }, `<p>Hôm nay không có gì đến hạn. ${Object.keys(S.review).length ? "Lịch ôn tiếp theo: " + Object.entries(S.review).map(([m, r]) => `${m} → ${r.due}`).join(", ") : "Hoàn thành một tầng để bắt đầu lịch ôn."}</p><a class="btn" href="#/">Về kim tự tháp</a>`)); return; }
    due.forEach(m => {
      const L = C.lessons[m.id]; if (!L) return;
      const blocks = L.sections.flatMap(s => s.blocks);
      const cards = shuffle(blocks.filter(b => b.type === "flashcards").flatMap(b => b.cards)).slice(0, 6);
      const qs = shuffle(blocks.filter(b => b.type === "quiz" || b.type === "mastery-check").flatMap(b => b.questions)).slice(0, 4);
      const sec = h("section", { class: "section" }, `<div class="section-head"><h2>${esc(m.title)}</h2><span class="mins">lần ôn ${S.review[m.id].step + 1}</span></div>`);
      const key = `review.${m.id}.${S.review[m.id].step}`;
      if (cards.length) sec.appendChild(renderBlock({ type: "flashcards", cards }, key + ".fc", { module: m }));
      if (qs.length) sec.appendChild(renderBlock({ type: "quiz", questions: qs, concepts: m.concepts }, key + ".q", { module: m }));
      sec.appendChild(h("button", { class: "btn primary", onclick: () => {
        const r = S.review[m.id]; r.step++; r.due = r.step < REVIEW_DAYS.length ? addDays(today(), REVIEW_DAYS[r.step]) : "9999-12-31"; S.xp += 10; logEvent("review", { module: m.id, step: r.step }); save();
        toast(r.step < REVIEW_DAYS.length ? `Đã ôn. Lần tới: ${r.due}` : "Tầng này đã vào trí nhớ dài hạn!"); viewReview();
      } }, "✓ Hoàn thành lần ôn này"));
      app.appendChild(sec);
    });
  }

  /* ------------------------------------------------------------ glossary + map */
  function viewGlossary() {
    app.innerHTML = "<h1>📚 Thuật ngữ</h1>";
    const q = h("input", { class: "search", type: "search", placeholder: "Tìm thuật ngữ (Việt hoặc Anh)…" });
    const dl = h("dl", { class: "gl" });
    const draw = () => { const s = q.value.toLowerCase(); dl.innerHTML = C.glossary.filter(t => !s || (t.en + t.vi + t.definition).toLowerCase().includes(s)).map(t => `<dt>${esc(t.en)}<small>${esc(t.vi)}</small></dt><dd>${md(t.definition)}${t.module ? `<a class="small" href="#/${t.module}">→ ${t.module}</a>` : ""}</dd>`).join(""); };
    q.addEventListener("input", draw); app.append(q, dl); draw();
  }
  function viewMap() {
    app.innerHTML = "<h1>🗺️ Bản đồ toàn khóa</h1><p class='muted'>Mỗi khái niệm và những gì cần học trước nó. Bấm để xem giải thích.</p>";
    const g = C.graph; if (!g) return;
    const modOf = {}; modules.forEach(m => m.concepts.forEach(c => modOf[c] = m));
    const block = { type: "concept-map", nodes: g.nodes.map(n => ({ id: n.id, label: n.name.vi.length <= 22 ? n.name.vi : n.name.en, detail: `*${n.name.en}* · tầng ${n.level}\n\n${n.definition}${modOf[n.id] ? `\n\nHọc ở: **${modOf[n.id].title}**` : ""}` })),
      edges: g.edges.filter(e => e.type === "prerequisite").map(e => ({ from: e.from, to: e.to })) };
    app.appendChild(renderBlock(block, "map", {}));
  }

  /* ------------------------------------------------------------ router */
  function route() {
    const parts = (location.hash.replace(/^#\/?/, "") || "").split("/");
    const r = parts[0];
    if (speaking) { speechSynthesis.cancel(); speaking = null; }
    setActiveNav(r);
    if (!r) viewHome();
    else if (r === "review") viewReview();
    else if (r === "glossary") viewGlossary();
    else if (r === "map") viewMap();
    else viewModule(r, parts[1] === "preview");
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------ boot */
  document.title = C.curriculum.title;
  $("#brand").textContent = C.curriculum.title;
  $("#theme").addEventListener("click", () => {
    const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark"; try { localStorage.setItem("b2c:theme", root.dataset.theme); } catch (e) { }
    location.reload();
  });
  try { const t = localStorage.getItem("b2c:theme"); if (t) document.documentElement.dataset.theme = t; } catch (e) { }
  window.addEventListener("hashchange", route);
  updateTopProgress();
  route();
})();
