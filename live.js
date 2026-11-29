/* ComboGesss — Risultati live.
   1) Interroga football-data.org (serve un token gratuito) e inserisce i risultati finali nei dati dell'app:
      classifica (statistiche-partita.js), giornate, Check e schedine si aggiornano da soli.
   2) Rilegge periodicamente i file ./data/ (e l'opzionale ./data/live.json).
   Dipende dalle globali di index.html: state, NATIONS, XLSX, cgDB, mergeResultRows,
   organizeMatchesIntoRounds, renderAll, formatExcelDate, autoLoadComboGesssData. */
(function () {
  "use strict";

  // Il browser non può chiamare football-data.org direttamente (CORS): si passa da un proxy (vedi proxy-live-worker.js)
  // Campionati dell'app raggiungibili col piano gratuito di football-data.org
  const CODE_MAP = { SA: "I1", PL: "E0", ELC: "E1", PD: "SP1", BL1: "D1", FL1: "F1" };
  const FILES_MS = 120000;                 // rilettura file dati
  const POLL_LIVE_MS = 60000;              // API: partite in corso (il piano gratuito ammette 10 richieste/min)
  const POLL_IDLE_MS = 600000;             // API: nessuna partita vicina
  const RESULTS_XLSX = "./data/all-euro-data-2026-2027.xlsx";
  const FIXTURES_XLSX = "./data/fixtures.xlsx";
  const LIVE_JSON = "./data/live.json";    // opzionale: [{Div,Date,HomeTeam,AwayTeam,FTHG,FTAG}]
  const LS_PROXY = "cg_live_proxy", LS_AUTO = "cg_auto_refresh";

  const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = s => document.querySelector(s);
  const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  let proxy = lsGet(LS_PROXY) || "";
  let auto = lsGet(LS_AUTO) !== "0";
  let liveRows = [];                // risultati FINALI presi dall'API (si ri-applicano dopo ogni ricarica file)
  let board = [];                   // partite di oggi mostrate nel pannello
  let apiMsg = "", lastApi = 0, lastFiles = 0, lastSig = null, busy = false, apiTimer = null, unmatched = 0;
  let lastStatsOpts = null;

  /* ---------- Utilità ---------- */
  function dmy(s) {
    const m = String(s || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
  }
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9 ]/g, "").replace(/\b(fc|ac|as|cf|sc|ssc|afc|us|cd|ud|sv|vfl|vfb|ca|rc|ogc|og|calcio|fk)\b/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  // somiglianza 0..1 fra due nomi di squadra (token uguali o uno prefisso dell'altro, es. "man" ~ "manchester")
  function sim(a, b) {
    const x = norm(a), y = norm(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    const xt = x.split(" "), yt = y.split(" ");
    let hit = 0;
    for (const t of xt) if (yt.some(u => u === t || (t.length >= 3 && u.startsWith(t)) || (u.length >= 3 && t.startsWith(u)))) hit++;
    const tok = hit / Math.max(xt.length, yt.length);
    const xs = x.replace(/ /g, ""), ys = y.replace(/ /g, "");
    const sub = (xs.length >= 4 && ys.includes(xs)) || (ys.length >= 4 && xs.includes(ys)) ? 0.9 : 0;
    return Math.max(tok, sub);
  }
  const bestSim = (names, ds) => Math.max(0, ...names.filter(Boolean).map(n => sim(n, ds)));

  function leagueName(code) {
    for (const n of NATIONS) for (const l of n.leagues) if (l.code === code) return `${n.emojiFlag || ""} ${l.name}`.trim();
    return code;
  }

  /* ---------- Abbinamento partita API → riga del dataset ---------- */
  function findDatasetRow(div, m) {
    const kt = Date.parse(m.utcDate);
    const hn = [m.homeTeam && m.homeTeam.name, m.homeTeam && m.homeTeam.shortName];
    const an = [m.awayTeam && m.awayTeam.name, m.awayTeam && m.awayTeam.shortName];
    let best = null, bestScore = 0;
    const pools = [state.fixturesRows || [], state.resultsRows || []];
    for (const pool of pools) for (const r of pool) {
      if (String(r.Div || r.DivCode || "").trim().toUpperCase() !== div) continue;
      const t = dmy(formatExcelDate(r.Date));
      if (t !== null && Number.isFinite(kt) && Math.abs(t - Date.UTC(new Date(kt).getUTCFullYear(), new Date(kt).getUTCMonth(), new Date(kt).getUTCDate())) > 36 * 3600e3) continue;
      const h = bestSim(hn, String(r.HomeTeam || r.Home || "")), a = bestSim(an, String(r.AwayTeam || r.Away || ""));
      if (h < 0.34 || a < 0.34) continue;
      if (h + a > bestScore) { bestScore = h + a; best = r; }
    }
    return bestScore >= 1.1 ? best : null;
  }

  /* ---------- Applicazione dei nuovi dati all'app ---------- */
  function refreshStatsOverlay() {
    const ov = document.getElementById("combogesssMatchStatsOverlay");
    if (!ov || ov.classList.contains("hidden") || !lastStatsOpts || typeof window.openMatchStatsScreen !== "function") return;
    const top = ov.scrollTop;
    const panel = Array.from(document.querySelectorAll("[data-cg-tab-panel]")).find(p => !p.classList.contains("hidden"));
    const tab = panel && panel.getAttribute("data-cg-tab-panel");
    window.openMatchStatsScreen(Object.assign({}, lastStatsOpts, { resultsRows: state.resultsRows, fixturesRows: state.fixturesRows }));
    if (tab && typeof window.switchMatchStatsTab === "function") window.switchMatchStatsTab(tab);
    ov.scrollTop = top;
  }

  async function applyData(rows, fixtures, note) {
    const keepRound = state.selectedRound;
    state.resultsRows = rows;
    if (fixtures && fixtures.length) state.fixturesRows = fixtures;
    try { await cgDB.set("combogesss_results", rows); } catch (_) {}
    state.roundsByLeague = organizeMatchesIntoRounds(state.resultsRows, state.fixturesRows);
    state.selectedRound = keepRound;                    // resta sulla giornata che stai guardando
    const dt = $("#dataStatusText");
    if (dt) dt.textContent = `${note} alle ${new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })} • ${rows.length} risultati`;
    await renderAll();
    refreshStatsOverlay();
  }

  /* ---------- API football-data.org ---------- */
  function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

  function kind(status) {
    if (status === "IN_PLAY" || status === "PAUSED" || status === "LIVE") return "live";
    if (status === "FINISHED" || status === "AWARDED") return "ft";
    if (status === "POSTPONED" || status === "SUSPENDED" || status === "CANCELLED") return "off";
    return "pre";
  }

  async function pollApi(manual) {
    if (!proxy) { apiMsg = "Inserisci l’indirizzo del proxy per attivare i risultati live."; render(); return; }
    if (busy) return;
    busy = true;
    try {
      const now = new Date(), tomorrow = new Date(now.getTime() + 864e5);
      const resp = await fetch(`${proxy}${proxy.includes("?") ? "&" : "?"}dateFrom=${ymd(now)}&dateTo=${ymd(tomorrow)}`);
      lastApi = Date.now();
      if (resp.status === 401 || resp.status === 403) { apiMsg = "Token del proxy non valido o non abilitato."; board = []; return; }
      if (resp.status === 429) { apiMsg = "Troppe richieste: riprovo tra poco."; return; }
      if (!resp.ok) { apiMsg = `Errore dal servizio (${resp.status}).`; return; }
      const data = await resp.json();
      const todayStart = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const newRows = [];
      board = []; unmatched = 0;
      for (const m of data.matches || []) {
        const div = CODE_MAP[m.competition && m.competition.code];
        if (!div) continue;
        const k = kind(m.status);
        const hg = m.score && m.score.fullTime ? m.score.fullTime.home : null;
        const ag = m.score && m.score.fullTime ? m.score.fullTime.away : null;
        const ko = new Date(m.utcDate);
        if (Date.UTC(ko.getFullYear(), ko.getMonth(), ko.getDate()) !== todayStart) continue;   // pannello: solo oggi
        board.push({ div, k, status: m.status, minute: m.minute, ko, home: m.homeTeam.shortName || m.homeTeam.name, away: m.awayTeam.shortName || m.awayTeam.name, hg, ag });
        if (k !== "ft" || !Number.isFinite(hg) || !Number.isFinite(ag)) continue;
        const row = findDatasetRow(div, m);
        if (!row) { unmatched++; continue; }
        if (String(row.FTHG) === String(hg) && String(row.FTAG) === String(ag)) continue;    // già presente
        newRows.push(Object.assign({}, row, { Div: div, FTHG: String(hg), FTAG: String(ag), FTR: hg > ag ? "H" : hg < ag ? "A" : "D" }));
      }
      apiMsg = "";
      if (newRows.length) {
        liveRows = mergeResultRows(liveRows, newRows);
        await applyData(mergeResultRows(state.resultsRows, newRows), null, "Risultati live aggiornati");
        toast(`⚡ ${newRows.length} nuovo/i risultato/i: classifica aggiornata`);
      } else if (manual) toast("Nessun nuovo risultato");
    } catch (e) {
      console.warn("Risultati live non raggiungibili:", e);
      apiMsg = "Proxy non raggiungibile: controlla l’indirizzo e che il Worker sia attivo.";
    } finally { busy = false; render(); scheduleApi(); }
  }

  function scheduleApi() {
    clearTimeout(apiTimer);
    if (!auto || !proxy) return;
    const near = board.some(b => b.k === "live" || (b.k === "pre" && Math.abs(b.ko - Date.now()) < 20 * 60e3));
    apiTimer = setTimeout(() => { if (!document.hidden) pollApi(false); else scheduleApi(); }, near ? POLL_LIVE_MS : POLL_IDLE_MS);
  }

  /* ---------- Rilettura file dati ---------- */
  function signature(rows) {
    let n = 0, h = 0;
    for (const r of rows) {
      if (r.FTHG === undefined || r.FTHG === "" || r.FTAG === undefined || r.FTAG === "") continue;
      n++;
      const s = `${r.Div || r.DivCode}|${r.HomeTeam || r.Home}|${r.AwayTeam || r.Away}|${r.FTHG}|${r.FTAG}`;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    }
    return `${rows.length}:${n}:${h}`;
  }
  async function readSheets(url, allSheets) {
    const resp = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) return null;
    const wb = XLSX.read(await resp.arrayBuffer(), { type: "array", cellDates: false });
    const rows = [];
    for (const name of (allSheets ? wb.SheetNames : [wb.SheetNames[0]])) {
      for (const r of XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: false })) {
        if (allSheets && !r.Div && !r.DivCode) r.Div = name;
        rows.push(r);
      }
    }
    return rows;
  }
  async function refreshFiles(manual) {
    if (busy) return;
    busy = true;
    try {
      let rows = null, fixtures = null, extra = [];
      try { rows = await readSheets(RESULTS_XLSX, true); } catch (e) { console.warn("Risultati non letti:", e); }
      try { fixtures = await readSheets(FIXTURES_XLSX, false); } catch (_) {}
      try {
        const r = await fetch(`${LIVE_JSON}?t=${Date.now()}`, { cache: "no-store" });
        if (r.ok) { const j = await r.json(); if (Array.isArray(j)) extra = j; }
      } catch (_) {}
      lastFiles = Date.now();
      if (!rows || !rows.length) { if (manual) toast("Impossibile leggere i file dati"); return; }
      rows = mergeResultRows(mergeResultRows(rows, extra), liveRows);       // live.json e API hanno la precedenza
      const sig = signature(rows);
      if (lastSig === null) lastSig = signature(state.resultsRows || []);
      if (sig === lastSig) { if (manual) toast("Nessun nuovo risultato"); return; }
      lastSig = sig;
      await applyData(rows, fixtures, "Dati aggiornati");
      toast("🏆 Nuovi risultati: classifica aggiornata");
    } catch (e) { console.error("Aggiornamento file fallito:", e); }
    finally { busy = false; render(); }
  }

  /* ---------- UI ---------- */
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "lv-toast"; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 4000);
  }
  const hhmm = ms => ms ? new Date(ms).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "—";

  function boardHtml() {
    if (!proxy) return "";
    if (!board.length) return `<div class="lv-msg">Nessuna partita di oggi nei campionati raggiungibili.</div>`;
    const by = {};
    board.forEach(b => (by[b.div] = by[b.div] || []).push(b));
    return Object.keys(by).map(div => `<div class="lv-lg">${esc(leagueName(div))}</div>` +
      by[div].sort((a, b) => a.ko - b.ko).map(b => {
        const badge = b.k === "live" ? `<span class="lv-b lv-live">● LIVE${b.minute ? " " + esc(b.minute) + "'" : ""}</span>`
          : b.k === "ft" ? `<span class="lv-b lv-ft">FINE</span>`
          : b.k === "off" ? `<span class="lv-b lv-off">${esc(b.status)}</span>`
          : `<span class="lv-b">${hhmm(b.ko)}</span>`;
        const sc = Number.isFinite(b.hg) && Number.isFinite(b.ag) ? `${b.hg} - ${b.ag}` : "–";
        return `<div class="lv-row"><span class="lv-t">${esc(b.home)}</span><span class="lv-s">${sc}</span><span class="lv-t lv-r">${esc(b.away)}</span>${badge}</div>`;
      }).join("")).join("");
  }

  function render() {
    const box = $("#lv-body");
    if (!box) return;
    const st = $("#lv-status");
    st.textContent = (apiMsg || (proxy ? `Ultimo controllo live ${hhmm(lastApi)}${unmatched ? ` • ${unmatched} risultato/i non abbinato/i ai tuoi dati` : ""}` : "")) +
      `${lastFiles ? ` • file dati ${hhmm(lastFiles)}` : ""}`;
    box.innerHTML = boardHtml();
  }

  function open() {
    if ($("#lv-overlay")) return;
    const o = document.createElement("div");
    o.id = "lv-overlay";
    o.innerHTML = `<div class="lv-panel">
      <div class="lv-top"><h3>⚡ Risultati live</h3><button class="lv-x" data-a="close" aria-label="Chiudi">✕</button></div>
      <div class="lv-bar">
        <input id="lv-proxy" type="url" placeholder="https://tuo-worker.workers.dev" value="${esc(proxy)}" autocomplete="off">
        <button class="lv-btn" data-a="save">Salva</button>
        <button class="lv-btn" data-a="now">🔄 Aggiorna ora</button>
        <label class="lv-chk"><input type="checkbox" id="lv-auto" ${auto ? "checked" : ""}> Auto</label>
      </div>
      <div class="lv-small">Indirizzo del proxy (Cloudflare Worker) che interroga football-data.org con il tuo token. Campionati coperti: Serie A, Premier League, Championship, La Liga, Bundesliga, Ligue 1.</div>
      <div id="lv-status" class="lv-small"></div>
      <div id="lv-body"></div></div>`;
    o.addEventListener("click", e => {
      if (e.target === o) return close();
      const a = e.target.closest("[data-a]"); if (!a) return;
      if (a.dataset.a === "close") close();
      else if (a.dataset.a === "save") {
        proxy = ($("#lv-proxy").value || "").trim(); lsSet(LS_PROXY, proxy);
        if (proxy) pollApi(true); else { board = []; apiMsg = ""; clearTimeout(apiTimer); render(); }
      } else if (a.dataset.a === "now") { refreshFiles(true); pollApi(true); }
    });
    o.addEventListener("change", e => {
      if (e.target.id === "lv-auto") { auto = e.target.checked; lsSet(LS_AUTO, auto ? "1" : "0"); scheduleApi(); }
    });
    document.body.appendChild(o);
    document.addEventListener("keydown", onEsc);
    render();
    if (proxy && !board.length) pollApi(false);
  }
  function onEsc(e) { if (e.key === "Escape") close(); }
  function close() { const o = $("#lv-overlay"); if (o) o.remove(); document.removeEventListener("keydown", onEsc); }

  function injectStyle() {
    const s = document.createElement("style");
    s.textContent = `
      #lv-overlay{position:fixed;inset:0;z-index:60;background:rgba(2,8,23,.82);backdrop-filter:blur(6px);display:flex;justify-content:center;align-items:flex-start;overflow-y:auto;padding:16px;color:#e6f4ff}
      #lv-overlay .lv-panel{width:100%;max-width:760px;background:linear-gradient(160deg,#061634,#031b30);border:1px solid rgba(56,189,248,.3);border-radius:16px;padding:16px}
      #lv-overlay .lv-top{display:flex;justify-content:space-between;align-items:center}
      #lv-overlay h3{font-family:Orbitron,sans-serif;font-size:calc(16px * var(--cg-fs,1));margin:0;text-shadow:0 0 10px rgba(34,211,238,.45)}
      #lv-overlay .lv-x{background:none;border:0;color:#86b3d8;font-size:calc(20px * var(--cg-fs,1));cursor:pointer}
      #lv-overlay .lv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0 6px}
      #lv-overlay input[type=url]{flex:1;min-width:180px;background:rgba(2,12,30,.8);color:#e6f4ff;border:1px solid rgba(56,189,248,.3);border-radius:8px;padding:7px 8px;font-size:calc(13px * var(--cg-fs,1))}
      #lv-overlay .lv-btn{padding:7px 12px;border-radius:10px;border:1px solid rgba(56,189,248,.35);background:rgba(2,12,30,.6);color:#e6f4ff;font-weight:700;font-size:calc(12px * var(--cg-fs,1));cursor:pointer}
      #lv-overlay .lv-chk{display:flex;gap:5px;align-items:center;font-size:calc(12px * var(--cg-fs,1));color:#b4d6f2}
      #lv-overlay .lv-small{font-size:calc(11px * var(--cg-fs,1));color:#86b3d8;margin-bottom:8px}
      #lv-overlay .lv-msg{padding:16px;text-align:center;color:#86b3d8}
      #lv-overlay .lv-lg{margin:12px 0 4px;font-weight:800;color:#67e8f9;font-size:calc(13px * var(--cg-fs,1))}
      #lv-overlay .lv-row{display:grid;grid-template-columns:1fr auto 1fr auto;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid rgba(56,189,248,.1);font-size:calc(13px * var(--cg-fs,1))}
      #lv-overlay .lv-t{font-weight:700}#lv-overlay .lv-r{text-align:right}
      #lv-overlay .lv-s{font-weight:900;font-variant-numeric:tabular-nums;color:#22d3ee;min-width:46px;text-align:center}
      #lv-overlay .lv-b{font-size:calc(10px * var(--cg-fs,1));font-weight:800;padding:2px 7px;border-radius:999px;border:1px solid rgba(134,179,216,.4);color:#b4d6f2;white-space:nowrap}
      #lv-overlay .lv-live{color:#fca5a5;border-color:#f87171}#lv-overlay .lv-ft{color:#6ee7b7;border-color:#34d399}
      .lv-toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:70;background:#0e7490;color:#fff;padding:10px 16px;border-radius:12px;font-weight:700;font-size:13px;box-shadow:0 4px 20px rgba(0,0,0,.4)}
    `;
    document.head.appendChild(s);
  }

  /* ---------- Integrazioni con il resto dell'app ---------- */
  // ricorda l'ultima partita aperta, per aggiornare la classifica mentre la guardi
  if (typeof window.openMatchStatsScreen === "function") {
    const orig = window.openMatchStatsScreen;
    window.openMatchStatsScreen = function (opts) { if (opts && opts.match) lastStatsOpts = opts; return orig.apply(this, arguments); };
  }
  // "🔄 Aggiorna Dati" ricarica i file: poi riapplico i risultati live dell'API
  if (typeof window.autoLoadComboGesssData === "function") {
    const origLoad = window.autoLoadComboGesssData;
    window.autoLoadComboGesssData = async function () {
      const r = await origLoad.apply(this, arguments);
      if (liveRows.length) {
        state.resultsRows = mergeResultRows(state.resultsRows, liveRows);
        state.roundsByLeague = organizeMatchesIntoRounds(state.resultsRows, state.fixturesRows);
        await renderAll();
      }
      return r;
    };
  }

  function mount() {
    injectStyle();
    const rb = document.getElementById("reloadDataBtn");
    if (!rb || document.getElementById("lvOpenBtn")) return;
    const b = document.createElement("button");
    b.id = "lvOpenBtn"; b.type = "button"; b.className = rb.className;
    b.textContent = "⚡ Live";
    b.addEventListener("click", open);
    rb.parentElement.insertBefore(b, rb);
    setInterval(() => { if (auto && !document.hidden) refreshFiles(false); }, FILES_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden || !auto) return;
      if (Date.now() - lastFiles > 60000) refreshFiles(false);
      if (proxy && Date.now() - lastApi > 60000) pollApi(false);
    });
    if (proxy) setTimeout(() => pollApi(false), 3000);        // primo controllo dopo il caricamento dei dati
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.CGLive = { open, close, pollApi, refreshFiles, sim };
})();
