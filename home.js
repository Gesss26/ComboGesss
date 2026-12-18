/* ComboGesss — Home a Nido d'Ape (Conto con Password, Palinsesto, Schedina, Impostazioni) */
(function () {
  "use strict";

  const VIEWS = ["home", "palinsesto", "conto", "impostazioni", "top3", "pengwin"];
  const SKEY = "combogesss_settings";
  const KEYS = ["combogesss_conto", "combogesss_schedine", "combogesss_schedina_defaults", SKEY];
  let current = "home";
  let contoUnlocked = false;

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function loadSet() { try { return JSON.parse(localStorage.getItem(SKEY) || "{}") || {}; } catch (_) { return {}; } }
  function saveSet(o) { try { localStorage.setItem(SKEY, JSON.stringify(o)); } catch (_) {} }
  function savedCount() { try { return (JSON.parse(localStorage.getItem("combogesss_schedine") || "[]") || []).length; } catch (_) { return 0; } }
  const DEFAULT_PIN = "Gesss";
  function getContoPin() { return String(loadSet().contoPin || DEFAULT_PIN).trim(); }

  const css = document.createElement("style");
  css.textContent = `
    body:not(.cg-v-palinsesto) > header, body:not(.cg-v-palinsesto) > main, body:not(.cg-v-palinsesto) > #checkSection { display: none !important; }
    .cg-page { display: none; position: relative; z-index: 2; width: 100%; min-height: 100vh; padding: 16px; box-sizing: border-box; color: #e6f4ff; font-family: "Exo 2", system-ui, sans-serif; }
    body.cg-v-home #cg-home, body.cg-v-conto #cg-conto, body.cg-v-impostazioni #cg-imp, body.cg-v-pengwin #cg-pengwin { display: block; }
    .cg-wrap { max-width: 880px; margin: 0 auto; }
    .cg-hero { text-align: center; padding: 10px 0 8px; }
    .cg-hero h1 { font-family: Orbitron, sans-serif; font-size:calc(28px * var(--cg-fs,1)); letter-spacing: .08em; margin: 4px 0 2px; text-shadow: 0 0 14px rgba(34,211,238,.55); }
    .cg-hero p { margin: 0; color: #86b3d8; font-size:calc(13px * var(--cg-fs,1)); }
    #cg-h-status { margin-top: 6px; font-size:calc(11px * var(--cg-fs,1)); color: #67e8f9; min-height: 14px; }

    /* =====================================================
       STRUTTURA A NIDO D'APE (ALVEARE ESAGONALE)
       ===================================================== */
    .cg-hive {
      --hex-w: clamp(134px, 34vw, 210px);
      --hex-h: calc(var(--hex-w) * 0.8660254);
      --hex-gap: clamp(8px, 1.8vw, 14px);
      --dx: calc(var(--hex-w) * 0.75 + var(--hex-gap) * 0.866);
      --dy: calc(var(--hex-h) * 0.5 + var(--hex-gap) * 0.5);
      position: relative;
      width: calc(var(--hex-w) * 2.5 + var(--hex-gap) * 2);
      height: calc(var(--hex-h) * 3 + var(--hex-gap) * 2.4);
      max-width: 100%;
      margin: 12px auto 6px;
    }

    .cg-hex-cell {
      --c: #22d3ee;
      position: absolute;
      left: 50%;
      top: 50%;
      width: var(--hex-w);
      height: var(--hex-h);
      margin-left: calc(var(--hex-w) / -2);
      margin-top: calc(var(--hex-h) / -2);
      clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
      -webkit-clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
      background: color-mix(in srgb, var(--c) 68%, rgba(255,255,255,0.18));
      padding: 2px;
      box-sizing: border-box;
      transition: transform .18s ease, filter .18s ease;
      filter: drop-shadow(0 0 12px color-mix(in srgb, var(--c) 28%, transparent));
    }

    .cg-hex-cell:hover {
      z-index: 10;
      filter: drop-shadow(0 0 22px color-mix(in srgb, var(--c) 60%, transparent));
    }

    .cg-pos-center {
      transform: translate(0, 0) scale(1.06);
      z-index: 4;
    }
    .cg-pos-center:hover { transform: translate(0, 0) scale(1.11); }

    .cg-pos-top { transform: translate(0, calc(-2 * var(--dy))); }
    .cg-pos-top:hover { transform: translate(0, calc(-2 * var(--dy))) scale(1.05); }

    .cg-pos-tr { transform: translate(var(--dx), calc(-1 * var(--dy))); }
    .cg-pos-tr:hover { transform: translate(var(--dx), calc(-1 * var(--dy))) scale(1.05); }

    .cg-pos-br { transform: translate(var(--dx), var(--dy)); }
    .cg-pos-br:hover { transform: translate(var(--dx), var(--dy)) scale(1.05); }

    .cg-pos-bot { transform: translate(0, calc(2 * var(--dy))); }
    .cg-pos-bot:hover { transform: translate(0, calc(2 * var(--dy))) scale(1.05); }

    .cg-pos-bl { transform: translate(calc(-1 * var(--dx)), var(--dy)); }
    .cg-pos-bl:hover { transform: translate(calc(-1 * var(--dx)), var(--dy)) scale(1.05); }

    .cg-pos-tl { transform: translate(calc(-1 * var(--dx)), calc(-1 * var(--dy))); }
    .cg-pos-tl:hover { transform: translate(calc(-1 * var(--dx)), calc(-1 * var(--dy))) scale(1.05); }

    .cg-tile {
      width: 100%;
      height: 100%;
      clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
      -webkit-clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
      border: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 3px;
      padding: 10px 22px;
      box-sizing: border-box;
      cursor: pointer;
      color: #e6f4ff;
      background: radial-gradient(circle at 50% 25%, color-mix(in srgb, var(--c) 26%, #09224a), #031326 85%);
      font-family: inherit;
    }

    .cg-pos-center .cg-tile {
      background: radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--c) 38%, #0c2e5e), #041933 88%);
    }

    .cg-tile.cg-busy { opacity: .75; cursor: progress; }
    .cg-tile.cg-busy .cg-ico { animation: cgSpin 1.1s linear infinite; }
    @keyframes cgSpin { to { transform: rotate(360deg); } }

    .cg-ico { font-size: clamp(24px, 5.5vw, 34px); line-height: 1; filter: drop-shadow(0 0 8px var(--c)); }
    .cg-t { font-family: Orbitron, sans-serif; font-size: clamp(11px, 2.5vw, 15px); font-weight: 800; letter-spacing: .04em; color: var(--c); line-height: 1.15; }
    .cg-s { font-size: clamp(9.5px, 2vw, 11px); color: #b4d6f2; line-height: 1.2; max-width: 92%; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

    @media (max-width: 440px) {
      .cg-hive {
        --hex-w: 36vw;
        --hex-gap: 6px;
      }
      .cg-tile { padding: 6px 14px; gap: 2px; }
      .cg-s { font-size: 9px; }
    }

    body:not(.cg-v-top3) #topAllSection { display: none !important; }
    #topAllSection { padding-top: calc(env(safe-area-inset-top, 0px) + 66px); }
    .cg-foot { text-align: center; margin-top: 14px; font-size:calc(11px * var(--cg-fs,1)); color: #5a7fa3; }
    .cg-bar { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .cg-bar h2 { margin: 0; font-family: Orbitron, sans-serif; font-size:calc(18px * var(--cg-fs,1)); letter-spacing: .05em; text-shadow: 0 0 10px rgba(34,211,238,.4); }
    .cg-btn { padding: 7px 12px; border-radius: 10px; border: 1px solid rgba(56,189,248,.35); background: rgba(10,38,74,.8); color: #e6f4ff; font-size:calc(12px * var(--cg-fs,1)); font-weight: 700; cursor: pointer; font-family: inherit; }
    .cg-btn:hover { border-color: #22d3ee; }
    .cg-primary { background: linear-gradient(135deg, #0891b2, #2563eb); color: #fff; box-shadow: 0 0 16px rgba(34,211,238,.3); }
    .cg-danger { border-color: rgba(239,68,68,.5); color: #fca5a5; }
    .cg-card { background: rgba(7,26,54,.72); border: 1px solid rgba(56,189,248,.24); border-radius: 14px; padding: 14px; margin-bottom: 14px; }
    .cg-set { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-top: 10px; }
    .cg-set label { display: flex; flex-direction: column; gap: 4px; font-size:calc(10px * var(--cg-fs,1)); text-transform: uppercase; letter-spacing: .06em; color: #86b3d8; }
    .cg-set input[type=text], .cg-set input[type=password], .cg-set input[type=number], .cg-set select { background: rgba(2,12,30,.8); color: #e6f4ff; border: 1px solid rgba(56,189,248,.3); border-radius: 8px; padding: 7px 8px; font-size:calc(13px * var(--cg-fs,1)); font-family: inherit; text-transform: none; letter-spacing: 0; }
    .cg-set .cg-chk { flex-direction: row; align-items: center; gap: 8px; text-transform: none; letter-spacing: 0; font-size:calc(13px * var(--cg-fs,1)); color: #e6f4ff; }
    .cg-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .cg-hint { font-size:calc(11px * var(--cg-fs,1)); color: #86b3d8; margin-top: 8px; }
    .cg-lockbox { max-width: 380px; margin: 40px auto; text-align: center; padding: 24px 18px; }
    .cg-lockbox input { width: 100%; box-sizing: border-box; text-align: center; font-size: 18px; letter-spacing: .15em; margin: 12px 0; padding: 10px; border-radius: 10px; border: 1px solid rgba(56,189,248,.4); background: rgba(2,12,30,.9); color: #fff; }
    .cg-lock-err { color: #f87171; font-size: 12px; min-height: 18px; margin-bottom: 8px; }
    body.cg-reduce *, body.cg-reduce *::before, body.cg-reduce *::after { animation: none !important; transition: none !important; }
    body.cg-reduce #techBgLayer { display: none; }
    #cg-nav-home { position: fixed; z-index: 80; left: calc(env(safe-area-inset-left, 0px) + 12px); top: calc(env(safe-area-inset-top, 0px) + 12px); display: none; align-items: center; gap: 8px; min-height: 42px; padding: 8px 14px; border-radius: 12px; font-weight: 800; font-size: calc(13px * var(--cg-fs,1)); font-family: inherit; color: #fff; cursor: pointer; background: rgba(8,145,178,.92); border: 1px solid rgba(165,243,252,.35); box-shadow: 0 8px 24px rgba(2,12,30,.6); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); touch-action: manipulation; }
    #cg-nav-home.cg-show { display: inline-flex; }
    #cg-conto.cg-page, #cg-imp.cg-page, #cg-pengwin.cg-page { padding-top: calc(env(safe-area-inset-top, 0px) + 66px); }
    #sk-overlay { padding-top: calc(env(safe-area-inset-top, 0px) + 66px) !important; }
    body.cg-v-palinsesto > header > div { padding-left: 124px; }
    @media (max-width: 520px) { .cg-hero h1 { font-size:calc(22px * var(--cg-fs,1)); } }
  `;
  document.head.appendChild(css);

  /* ---------- Aggiornamento dati via GitHub Actions ---------- */
  const GH_REPO = "Gesss26/ComboGesss";
  const GH_WORKFLOW = "update-data.yml";
  const GH_TOKEN_KEY = "combogesss_gh_token";
  const GH_BRANCH_KEY = "combogesss_gh_branch";
  let updRunning = false;

  function ghToken() { try { return (localStorage.getItem(GH_TOKEN_KEY) || "").trim(); } catch (_) { return ""; } }
  function ghBranch() { try { return (localStorage.getItem(GH_BRANCH_KEY) || "main").trim() || "main"; } catch (_) { return "main"; } }
  function ghHeaders(tok) {
    return { "Accept": "application/vnd.github+json", "Authorization": "Bearer " + tok, "X-GitHub-Api-Version": "2022-11-28" };
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function setUpd(txt) { const e = document.getElementById("cg-s-upd"); if (e) e.textContent = txt; }
  function setUpdBusy(b) {
    updRunning = b;
    const t = document.querySelector('.cg-tile[data-act="update"]');
    if (t) { t.classList.toggle("cg-busy", b); t.disabled = b; }
  }

  async function runDataUpdate() {
    if (updRunning) return;
    const tok = ghToken();
    if (!tok) {
      setUpd("⚠️ Serve il token GitHub");
      alert("Per aggiornare i dati da qui serve un token GitHub (una sola volta).\nTi porto in Impostazioni → Aggiornamento dati.");
      nav("impostazioni");
      return;
    }
    setUpdBusy(true);
    setUpd("Avvio su GitHub…");
    const base = "https://api.github.com/repos/" + GH_REPO + "/actions/workflows/" + GH_WORKFLOW;
    const startedAt = Date.now();
    try {
      const r = await fetch(base + "/dispatches", {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, ghHeaders(tok)),
        body: JSON.stringify({ ref: ghBranch() })
      });
      if (r.status !== 204) {
        let msg = "Errore " + r.status;
        if (r.status === 401) msg = "Token non valido";
        else if (r.status === 403) msg = "Permesso Actions mancante";
        else if (r.status === 404) msg = "Workflow non trovato";
        else if (r.status === 422) msg = "Branch '" + ghBranch() + "' non valido";
        setUpd("❌ " + msg);
        setUpdBusy(false);
        return;
      }

      setUpd("⏳ In coda…");
      let run = null;
      for (let i = 0; i < 72 && !(run && run.status === "completed"); i++) {
        await sleep(5000);
        try {
          const q = await fetch(base + "/runs?event=workflow_dispatch&per_page=5&t=" + Date.now(), { headers: ghHeaders(tok), cache: "no-store" });
          if (!q.ok) continue;
          const j = await q.json();
          const cand = (j.workflow_runs || []).find(x => new Date(x.created_at).getTime() >= startedAt - 60000);
          if (cand) {
            run = cand;
            const sec = Math.round((Date.now() - startedAt) / 1000);
            setUpd(run.status === "in_progress" ? "⚙️ In corso " + sec + "s" : "⏳ In coda " + sec + "s");
          }
        } catch (_) {}
      }

      if (!run || run.status !== "completed") {
        setUpd("⌛ Ancora in corso");
        setUpdBusy(false);
        return;
      }
      if (run.conclusion !== "success") {
        setUpd("❌ Errore " + run.conclusion);
        setUpdBusy(false);
        return;
      }

      for (let s = 30; s > 0; s--) { setUpd("✅ Pubblicazione… " + s + "s"); await sleep(1000); }
      setUpd("📥 Ricarico…");
      try { if (typeof autoLoadComboGesssData === "function") await autoLoadComboGesssData(true); } catch (_) {}
      const d = new Date();
      setUpd("✅ Aggiornato " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"));
    } catch (e) {
      setUpd("❌ Errore di rete");
    }
    setUpdBusy(false);
  }

  const HIVE_CELLS = [
    { pos: "center", go: "palinsesto",   ico: "📅", t: "Palinsesto",    c: "#22d3ee", sid: "cg-s-pal" },
    { pos: "top",    go: "impostazioni", ico: "⚙️", t: "Impostazioni",  c: "#a78bfa", sid: "cg-s-imp" },
    { pos: "tr",     go: "top3",         ico: "🏆", t: "Top 3 All",     c: "#f59e0b", sid: "cg-s-top" },
    { pos: "br",     go: "schedina",     ico: "🎟️", t: "Schedina",      c: "#fbbf24", sid: "cg-s-sch" },
    { pos: "bot",    act: "update",      ico: "🔄", t: "Aggiorna Dati", c: "#38bdf8", sid: "cg-s-upd", def: "Aggiorna dati" },
    { pos: "bl",     go: "conto",        ico: "💰", t: "Conto",         c: "#34d399", sid: "cg-s-conto" },
    { pos: "tl",     go: "pengwin",      ico: "🐧", t: "Pengwin",       c: "#60a5fa", sid: "cg-s-pg" }
  ];

  function build() {
    const mk = (id, html) => { const d = document.createElement("section"); d.id = id; d.className = "cg-page"; d.innerHTML = html; document.body.appendChild(d); return d; };
    const hiveHtml = HIVE_CELLS.map(x => {
      const attr = x.act ? `data-act="${x.act}"` : `data-go="${x.go}"`;
      return `
        <div class="cg-hex-cell cg-pos-${x.pos}" style="--c:${x.c}">
          <button class="cg-tile" ${attr} type="button">
            <span class="cg-ico">${x.ico}</span>
            <span class="cg-t">${x.t}</span>
            <span class="cg-s" id="${x.sid}">${x.def || "…"}</span>
          </button>
        </div>`;
    }).join("");

    mk("cg-home", `<div class="cg-wrap"><div class="cg-hero"><div style="font-size:calc(40px * var(--cg-fs,1))">⚽</div><h1>ComboGesss</h1><p>Statistiche calcio europee 2026/27</p><div id="cg-h-status"></div></div><div class="cg-hive">${hiveHtml}</div><div class="cg-foot" id="cg-h-foot"></div></div>`);
    mk("cg-conto", `<div class="cg-wrap"><div class="cg-bar"><h2>💰 Conto</h2><button id="cg-lock-now" class="cg-btn" style="margin-left:auto;display:none" type="button">🔒 Blocca</button></div><div id="cg-conto-body"></div></div>`);
    mk("cg-pengwin", `<div class="cg-wrap"><div class="cg-bar"><h2>🐧 Pengwin — Giocate Top Campionati</h2></div><div id="cg-pengwin-body"></div></div>`);
    mk("cg-imp", `<div class="cg-wrap"><div class="cg-bar"><h2>⚙️ Impostazioni</h2></div><div id="cg-imp-body"></div></div>`);
    document.addEventListener("click", ev => {
      const u = ev.target.closest('[data-act="update"]'); if (u) { runDataUpdate(); return; }
      const t = ev.target.closest("[data-go]"); if (t) nav(t.dataset.go);
    });
    $("#cg-lock-now").addEventListener("click", () => { contoUnlocked = false; renderContoProtected(); });

    const nb = document.createElement("button");
    nb.id = "cg-nav-home"; nb.type = "button"; nb.setAttribute("aria-label", "Torna alla Home");
    nb.innerHTML = "<span>🏠</span><span>Home</span>";
    nb.addEventListener("click", goHome);
    document.body.appendChild(nb);
  }

  function statsOpen() { const o = document.getElementById("combogesssMatchStatsOverlay"); return !!o && !o.classList.contains("hidden"); }
  function schedinaOpen() { return !!document.getElementById("sk-overlay"); }
  function updateNav() {
    const b = document.getElementById("cg-nav-home");
    if (!b) return;
    b.classList.toggle("cg-show", (current !== "home" || schedinaOpen()) && !statsOpen());
  }
  function goHome() {
    try { if (window.CGSchedina && schedinaOpen()) window.CGSchedina.close(); } catch (_) {}
    try { if (statsOpen() && window.closeMatchStatsScreen) window.closeMatchStatsScreen(); } catch (_) {}
    if (current === "home") { go("home"); updateNav(); window.scrollTo(0, 0); return; }
    nav("home");
  }

  function renderContoProtected() {
    const pin = getContoPin();
    const lockBtn = $("#cg-lock-now");
    if (lockBtn) lockBtn.style.display = contoUnlocked ? "inline-block" : "none";

    if (contoUnlocked) {
      if (window.CGConto) window.CGConto.render($("#cg-conto-body"));
      return;
    }

    $("#cg-conto-body").innerHTML = `
      <div class="cg-card cg-lockbox">
        <div style="font-size:38px">🔒</div>
        <h3 style="margin:8px 0 4px;font-family:Orbitron,sans-serif">Area Conto Protetta</h3>
        <div class="cg-hint">Inserisci la password per visualizzare saldo e movimenti.</div>
        <input id="cg-pin-in" type="password" placeholder="Password / PIN" autocomplete="current-password">
        <div id="cg-pin-err" class="cg-lock-err"></div>
        <button id="cg-pin-go" class="cg-btn cg-primary" style="width:100%" type="button">🔓 Sblocca Conto</button>
      </div>`;

    const check = () => {
      const val = ($("#cg-pin-in").value || "").trim();
      if (val === pin) {
        contoUnlocked = true;
        renderContoProtected();
      } else {
        $("#cg-pin-err").textContent = "Password errata. Riprova.";
        $("#cg-pin-in").value = "";
        $("#cg-pin-in").focus();
      }
    };
    $("#cg-pin-go").addEventListener("click", check);
    $("#cg-pin-in").addEventListener("keydown", e => { if (e.key === "Enter") check(); });
    setTimeout(() => { const inp = $("#cg-pin-in"); if (inp) inp.focus(); }, 50);
  }

  function go(v) {
    if (v === "schedina") { if (window.CGSchedina) window.CGSchedina.open(); return; }
    if (!VIEWS.includes(v)) v = "home";
    try { if (v !== "top3" && window.cgTopAllIsOpen && window.cgTopAllIsOpen()) window.toggleTopAll(false); } catch (_) {}
    VIEWS.forEach(x => document.body.classList.remove("cg-v-" + x));
    document.body.classList.add("cg-v-" + v);
    current = v;
    if (v === "top3") { try { window.toggleTopAll(true); } catch (_) {} }
    if (v === "home") refreshHome();
    else if (v === "conto") renderContoProtected();
    else if (v === "impostazioni") renderSettings();
    else if (v === "pengwin") { if (window.CGPengwin) window.CGPengwin.render($("#cg-pengwin-body")); }
    window.scrollTo(0, 0);
    updateNav();
  }
  window.cgGoHome = goHome;
  function nav(v) { if (v === "schedina") return go(v); if (location.hash === "#" + v) go(v); else location.hash = "#" + v; }

  function todayStr() {
    if (typeof getTodayStr === "function") return getTodayStr();
    const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }

  function refreshHome() {
    const set = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
    if (!contoUnlocked) {
      set("cg-s-conto", "🔒 Protetto");
    } else if (window.CGConto) {
      const s = window.CGConto.getSummary(), f = window.CGConto.fmt;
      set("cg-s-conto", `Saldo ${f(s.balance)}`);
    }
    let pal = "Caricamento…";
    try {
      const rbl = state.roundsByLeague || {}, keys = Object.keys(rbl);
      if (keys.length) {
        let n;
        const td = todayStr();
        if (refreshHome._c && refreshHome._c.rbl === rbl && refreshHome._c.td === td) { n = refreshHome._c.n; }
        else {
          n = 0;
          keys.forEach(k => (rbl[k] || []).forEach(r => (r.matches || []).forEach(m => { if (m.date === td) n++; })));
          refreshHome._c = { rbl, td, n };
        }
        pal = n ? `${n} partite oggi` : `${keys.length} campionati`;
      }
    } catch (_) {}
    set("cg-s-pal", pal);
    const d = window.CGSchedina ? window.CGSchedina.getDefaults() : { target: 3 };
    set("cg-s-sch", `Quota ${d.target} · ${savedCount()} salv.`);
    set("cg-s-imp", "Preferenze");
    set("cg-s-pg", window.CGPengwin ? window.CGPengwin.getSummary() : "Top campionati");
    set("cg-s-top", "12+Under 4,5");
    const st = document.getElementById("dataStatusText"); set("cg-h-status", st ? st.textContent.trim().slice(0, 90) : "");
    const v = document.getElementById("appVersion"); set("cg-h-foot", v ? v.textContent : "");
  }

  function sel(id, opts, cur) { return `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? "selected" : ""}>${l}</option>`).join("")}</select>`; }

  function renderSettings() {
    const S = loadSet();
    const O = window.CGSchedina ? window.CGSchedina.OPTS : null, D = window.CGSchedina ? window.CGSchedina.getDefaults() : null;
    const sched = O ? `<div class="cg-card"><h3>🎟️ Schedina — valori predefiniti</h3><div class="cg-set"><label>Quota target<input id="sd-target" type="number" step="0.1" min="1.2" value="${D.target}"></label><label>Tolleranza${sel("sd-tol", O.tol, D.tol)}</label><label>Eventi min${sel("sd-minLegs", O.min, D.minLegs)}</label><label>Eventi max${sel("sd-maxLegs", O.max, D.maxLegs)}</label><label>Modalità${sel("sd-mode", O.mode, D.mode)}</label><label>Fonte stime${sel("sd-source", O.source, D.source)}</label><label>Ambito${sel("sd-scope", O.scope, D.scope)}</label><label>Prob. minima${sel("sd-minPct", O.pct, D.minPct)}</label><label class="cg-chk"><input id="sd-includeFair" type="checkbox" ${D.includeFair ? "checked" : ""}> Includi quote equa</label></div><div class="cg-row"><button class="cg-btn" data-set="resetdef">↺ Ripristina valori di fabbrica</button></div><div class="cg-hint">Si salvano da soli e vengono usati ogni volta che apri il generatore.</div></div>` : "";

    $("#cg-imp-body").innerHTML = `
      <div class="cg-card"><h3>🔒 Sicurezza Conto</h3>
        <div class="cg-set">
          <label>Nuova password Conto<input id="sec-pin" type="password" placeholder="Inserisci password o PIN"></label>
          <label>Conferma password<input id="sec-pin2" type="password" placeholder="Ripeti password"></label>
        </div>
        <div class="cg-row">
          <button class="cg-btn cg-primary" data-set="save-pin">💾 Salva password</button>
          <button class="cg-btn cg-danger" data-set="del-pin">↺ Ripristina password predefinita</button>
        </div>
        <div class="cg-hint">Password attiva: il Conto richiede lo sblocco all'apertura.</div>
      </div>
      <div class="cg-card"><h3>🧭 Generale</h3><div class="cg-set"><label>Schermata di avvio${sel("st-start", [["home", "🏠 Home"], ["palinsesto", "📅 Palinsesto"]], S.startView || "home")}</label><label>Simbolo valuta${sel("st-cur", [["€", "€ Euro"], ["$", "$ Dollaro"], ["£", "£ Sterlina"], ["CHF", "CHF Franco"]], S.currency || "€")}</label><label class="cg-chk"><input id="st-motion" type="checkbox" ${S.reduceMotion ? "checked" : ""}> Riduci animazioni (telefoni lenti)</label></div></div>
      ${window.cgAppearance ? window.cgAppearance.html() : ""}
      ${sched}
      <div class="cg-card"><h3>💾 Dati e backup</h3><div class="cg-row"><button class="cg-btn cg-primary" data-set="export">⬇️ Esporta backup (JSON)</button><button class="cg-btn" data-set="import">⬆️ Importa backup</button><input id="st-file" type="file" accept="application/json,.json" style="display:none"></div><div class="cg-row"><button class="cg-btn cg-danger" data-set="wipe-conto">🗑️ Cancella Conto</button><button class="cg-btn cg-danger" data-set="wipe-sched">🗑️ Cancella schedine salvate</button><button class="cg-btn cg-danger" data-set="wipe-all">⚠️ Cancella tutto</button></div><div class="cg-hint">I dati restano solo su questo dispositivo (localStorage). Esporta un backup prima di cambiare telefono o browser.</div></div>
      <div class="cg-card"><h3>🔄 Aggiornamento dati (GitHub)</h3>
        <div class="cg-set">
          <label>Token GitHub<input id="gh-token" type="password" autocomplete="off" placeholder="${ghToken() ? "Token salvato ✓ (lascia vuoto per tenerlo)" : "github_pat_…"}"></label>
          <label>Branch<input id="gh-branch" type="text" value="${esc(ghBranch())}"></label>
        </div>
        <div class="cg-row">
          <button class="cg-btn cg-primary" data-set="save-gh">💾 Salva</button>
          <button class="cg-btn cg-danger" data-set="del-gh">🗑️ Rimuovi token</button>
        </div>
        <div class="cg-hint">Serve per il pulsante «Aggiorna Dati» della Home. Su GitHub: Settings → Developer settings → Personal access tokens → Fine-grained tokens → solo il repository ${esc(GH_REPO)} → permessi <b>Actions: Read and write</b> (per «Aggiorna Dati») e <b>Contents: Read and write</b> (per salvare il Conto in Excel). Il token resta solo su questo dispositivo e non viene incluso nei backup.</div>
      </div>
      <div class="cg-card"><h3>ℹ️ App</h3><div class="cg-hint" style="margin-top:0">${esc((document.getElementById("appVersion") || {}).textContent || "")} · ${esc(((document.getElementById("dataStatusText") || {}).textContent || "").trim().slice(0, 120))}</div><div class="cg-row"><button class="cg-btn" data-set="refresh">🔄 Aggiorna app (svuota cache)</button></div></div>`;
    if (window.cgAppearance) window.cgAppearance.bind($("#cg-imp-body"));
  }

  function applyGeneral() { document.body.classList.toggle("cg-reduce", !!loadSet().reduceMotion); }

  function onSettingsChange(ev) {
    const id = ev.target.id || "";
    if (id.startsWith("st-")) {
      const S = loadSet();
      if (id === "st-start") S.startView = ev.target.value;
      else if (id === "st-cur") S.currency = ev.target.value;
      else if (id === "st-motion") S.reduceMotion = ev.target.checked;
      else if (id === "st-file") return importFile(ev.target.files.item(0));
      saveSet(S); applyGeneral();
    } else if (id.startsWith("sd-") && window.CGSchedina) {
      const k = id.slice(3), el = ev.target;
      let v = el.type === "checkbox" ? el.checked : el.value;
      if (["target", "tol", "minLegs", "maxLegs", "minPct"].includes(k)) v = parseFloat(String(v).replace(",", "."));
      if (k === "target" && !(v >= 1.2)) return;
      const d = {}; d[k] = v; window.CGSchedina.setDefaults(d);
      if (k === "minLegs" || k === "maxLegs") renderSettings();
    }
  }

  function download(name, text) {
    const u = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1500);
  }
  function importFile(f) {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const o = JSON.parse(r.result);
        if (!o || o.app !== "combogesss" || typeof o.data !== "object") throw new Error("File non valido");
        if (!confirm("Importare il backup? I dati attuali verranno sostituiti.")) return;
        KEYS.forEach(k => { if (o.data[k] !== undefined) localStorage.setItem(k, JSON.stringify(o.data[k])); });
        alert("Backup importato. L'app si ricarica."); location.reload();
      } catch (e) { alert("Impossibile importare: " + e.message); }
    };
    r.readAsText(f);
  }

  function onSettingsClick(ev) {
    const t = ev.target.closest("[data-set]");
    if (!t) return;
    const a = t.dataset.set;
    if (a === "save-pin") {
      const p1 = ($("#sec-pin").value || "").trim();
      const p2 = ($("#sec-pin2").value || "").trim();
      if (!p1) { alert("Inserisci una password valida."); return; }
      if (p1 !== p2) { alert("Le due password non coincidono."); return; }
      const S = loadSet(); S.contoPin = p1; saveSet(S);
      contoUnlocked = false;
      alert("Password salvata! Il Conto ora è protetto.");
      renderSettings();
    }
    else if (a === "del-pin") {
      const check = prompt("Inserisci la password attuale per ripristinare quella predefinita:", "");
      if (check !== getContoPin()) { alert("Password errata."); return; }
      const S = loadSet(); delete S.contoPin; saveSet(S);
      contoUnlocked = false;
      alert("Password predefinita ripristinata.");
      renderSettings();
    }
    else if (a === "save-gh") {
      const tk = ($("#gh-token").value || "").trim();
      const br = ($("#gh-branch").value || "").trim() || "main";
      try {
        if (tk) localStorage.setItem(GH_TOKEN_KEY, tk);
        localStorage.setItem(GH_BRANCH_KEY, br);
      } catch (_) {}
      alert(ghToken() ? "Salvato! Ora puoi usare «Aggiorna Dati» dalla Home." : "Branch salvato. Manca ancora il token.");
      renderSettings();
    }
    else if (a === "del-gh") {
      if (confirm("Rimuovere il token GitHub da questo dispositivo?")) { try { localStorage.removeItem(GH_TOKEN_KEY); } catch (_) {} renderSettings(); }
    }
    else if (a === "export") {
      const data = {}; KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v !== null) data[k] = JSON.parse(v); } catch (_) {} });
      download(`combogesss-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: "combogesss", version: 1, exportedAt: Date.now(), data }, null, 2));
    }
    else if (a === "import") $("#st-file").click();
    else if (a === "resetdef") { if (window.CGSchedina) window.CGSchedina.resetDefaults(); renderSettings(); }
    else if (a === "wipe-conto") { if (confirm("Cancellare TUTTE le voci del Conto?")) { localStorage.removeItem("combogesss_conto"); alert("Conto cancellato."); } }
    else if (a === "wipe-sched") { if (confirm("Cancellare tutte le schedine salvate?")) { localStorage.removeItem("combogesss_schedine"); alert("Schedine cancellate."); } }
    else if (a === "wipe-all") {
      if (confirm("Cancellare TUTTI i dati (Conto, schedine, impostazioni)?")) {
        KEYS.forEach(k => localStorage.removeItem(k));
        alert("Dati cancellati. L'app si ricarica."); location.reload();
      }
    }
    else if (a === "refresh") {
      const done = () => location.reload();
      try {
        const jobs = [];
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          jobs.push(navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))));
        }
        if (window.caches && caches.keys) {
          jobs.push(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))));
        }
        Promise.all(jobs).then(done, done);
      } catch (_) { done(); }
    }
  }

  function init() {
    build();
    applyGeneral();
    const imp = $("#cg-imp");
    imp.addEventListener("click", onSettingsClick);
    imp.addEventListener("change", onSettingsChange);
    window.addEventListener("hashchange", () => go(location.hash.replace("#", "")));
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
    const sv = loadSet().startView;
    go(VIEWS.includes(sv) ? sv : "home");
    // La Home si aggiorna solo quando la apro o la rivedo (menù, ritorno da card/schedina,
    // fine caricamento dati, ritorno sulla scheda del browser), non più a intervalli.
    // Resta solo un controllo leggerissimo per mostrare/nascondere il tasto Home.
    setInterval(() => { if (!document.hidden) updateNav(); }, 1500);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (current === "home") refreshHome(); updateNav(); } });
    window.addEventListener("hashchange", updateNav);
    window.cgHomeRefresh = () => { if (current === "home") refreshHome(); };
    // Ritorno dalla scheda statistiche di una partita o dalla schedina
    const afterClose = (obj, name) => {
      if (!obj || typeof obj[name] !== "function" || obj[name]._cgHome) return;
      const orig = obj[name];
      obj[name] = function () { const r = orig.apply(this, arguments); setTimeout(() => { if (current === "home") refreshHome(); updateNav(); }, 0); return r; };
      obj[name]._cgHome = true;
    };
    afterClose(window, "closeMatchStatsScreen");
    afterClose(window.CGSchedina, "close");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();