/* ComboGesss — Pengwin: elenco di TUTTE le partite dei 5 campionati principali
   (Serie A, Premier League, La Liga, Bundesliga, Ligue 1), con selezione
   e esportazione della schedina in file di testo.
   Nessuna immagine, nessun partite.json: legge i dati già caricati dall'app
   in window.state.roundsByLeague (popolato dal palinsesto). */
(function () {
  "use strict";

  // I 5 campionati richiesti (codici usati in home.js / NATIONS)
  const TOP5 = [
    { code: "I1",  nation: "Italia",     name: "Serie A",        flag: "🇮🇹" },
    { code: "E0",  nation: "Inghilterra", name: "Premier League", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
    { code: "SP1", nation: "Spagna",     name: "La Liga",        flag: "🇪🇸" },
    { code: "D1",  nation: "Germania",   name: "Bundesliga",     flag: "🇩🇪" },
    { code: "F1",  nation: "Francia",    name: "Ligue 1",        flag: "🇫🇷" }
  ];

  let root = null;
  let selected = new Set();      // chiavi: "m:<lgCode>:<home>|<away>|<date>"
  let filterText = "";
  let filterLeague = "";         // "" = tutti, altrimenti code
  let filterOnlyToday = false;
  let lastRenderKey = "";

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const css = document.createElement("style");
  css.textContent = `
    .pg-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
    .pg-sub { font-size:calc(12px * var(--cg-fs,1)); color:#86b3d8; margin-top:4px; }
    .pg-toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:12px; }
    .pg-toolbar input[type=text] { background:rgba(2,12,30,.8); color:#e6f4ff;
      border:1px solid rgba(56,189,248,.3); border-radius:8px; padding:6px 9px;
      font-size:calc(12px * var(--cg-fs,1)); font-family:inherit; flex:1 1 200px; min-width:0; }
    .pg-toolbar select { background:rgba(2,12,30,.8); color:#e6f4ff;
      border:1px solid rgba(56,189,248,.3); border-radius:8px; padding:6px 9px;
      font-size:calc(12px * var(--cg-fs,1)); font-family:inherit; }
    .pg-toggle { display:inline-flex; align-items:center; gap:6px; padding:5px 10px;
      border-radius:8px; border:1px solid rgba(56,189,248,.3); background:rgba(10,38,74,.6);
      color:#e6f4ff; font-size:calc(12px * var(--cg-fs,1)); font-weight:700; cursor:pointer; }
    .pg-toggle.on { border-color:#fbbf24; background:rgba(251,191,36,.15); color:#fbbf24; }

    .pg-group { margin-top:16px; }
    .pg-group-title { font-size:calc(13px * var(--cg-fs,1)); font-weight:800; color:#67e8f9;
      border-bottom:1px solid rgba(56,189,248,.25); padding-bottom:5px; margin-bottom:8px;
      display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
    .pg-round-label { font-size:calc(11px * var(--cg-fs,1)); color:#86b3d8; font-weight:600;
      margin:8px 0 4px; }
    .pg-list { display:flex; flex-direction:column; gap:6px; }
    .pg-partita { display:flex; align-items:center; gap:10px; padding:9px 12px; border-radius:10px;
      background:rgba(2,12,30,.65); border:1px solid rgba(56,189,248,.18);
      font-size:calc(12px * var(--cg-fs,1)); color:#d7ecff; cursor:pointer;
      transition:border-color .15s, background .15s; }
    .pg-partita:hover { border-color:#22d3ee; }
    .pg-partita.is-selected { border-color:#fbbf24; background:rgba(251,191,36,.12);
      box-shadow:0 0 14px rgba(251,191,36,.22); }
    .pg-partita .pg-p-chk { width:18px; height:18px; accent-color:#fbbf24; flex:0 0 auto; cursor:pointer; }
    .pg-partita .pg-p-main { flex:1 1 auto; min-width:0; }
    .pg-partita .pg-p-teams { font-weight:700; color:#e6f4ff; }
    .pg-partita .pg-p-meta { font-size:calc(10.5px * var(--cg-fs,1)); color:#86b3d8; margin-top:2px;
      display:flex; flex-wrap:wrap; gap:4px 10px; }
    .pg-partita .pg-p-odds { color:#34d399; font-weight:800; }
    .pg-partita .pg-p-result { color:#fbbf24; font-weight:800; }
    .pg-partita.is-played { opacity:.75; }
    .pg-empty { padding:18px; text-align:center; color:#86b3d8; font-size:calc(12px * var(--cg-fs,1));
      border:1px dashed rgba(56,189,248,.3); border-radius:12px; }
    .pg-selbar { position:sticky; bottom:0; z-index:20; background:rgba(4,17,42,.96);
      border-top:1px solid rgba(56,189,248,.35); padding:10px 12px; display:flex;
      align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;
      border-radius:12px; margin-top:14px; }
    .pg-selbar .pg-selcount { font-size:calc(12px * var(--cg-fs,1)); color:#e6f4ff; font-weight:700; }
    .pg-err { color:#fca5a5; font-size:calc(12px * var(--cg-fs,1)); margin-top:6px; }
    .pg-badge-sel { background:rgba(251,191,36,.18); color:#fbbf24;
      border:1px solid rgba(251,191,36,.45); border-radius:999px; padding:1px 8px;
      font-size:calc(10px * var(--cg-fs,1)); font-weight:800; }
  `;
  document.head.appendChild(css);

  /* ---------- Accesso ai dati del palinsesto ---------- */
  function getRounds() {
    // home.js espone `state` globale (const in scope modulo, ma assegnata a window? No.)
    // Proviamo varie fonti, in ordine di preferenza.
    if (window.state && window.state.roundsByLeague) return window.state.roundsByLeague;
    // Fallback: alcuni build espongono window.roundsByLeague
    if (window.roundsByLeague) return window.roundsByLeague;
    return null;
  }

  function todayStr() {
    if (typeof window.getTodayStr === "function") return window.getTodayStr();
    const d = new Date();
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }

  function matchKey(lg, m) {
    return `m:${lg}:${m.home}|${m.away}|${m.date}|${m.time || ""}`;
  }

  function matchSortKey(m) {
    const dm = String(m.date || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!dm) return Number.POSITIVE_INFINITY;
    const tm = String(m.time || "").match(/^(\d{1,2}):(\d{2})/);
    const hh = tm ? parseInt(tm[1], 10) : 0;
    const mi = tm ? parseInt(tm[2], 10) : 0;
    return Date.UTC(parseInt(dm[3], 10), parseInt(dm[2], 10) - 1, parseInt(dm[1], 10), hh, mi);
  }

  /* ---------- Raccolta partite filtrate ---------- */
  function collectMatches() {
    const rounds = getRounds();
    if (!rounds) return { ok: false, groups: [] };

    const txt = filterText.trim().toLowerCase();
    const today = todayStr();
    const groups = [];

    TOP5.forEach(top => {
      if (filterLeague && filterLeague !== top.code) return;
      const leagueRounds = rounds[top.code] || [];
      // Prendo la giornata corrente (quella con partite da oggi in poi) o l'ultima
      let targetRound = null;
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const toD = (str) => {
        const m = String(str || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
      };
      for (const r of leagueRounds) {
        if ((r.matches || []).some(m => { const d = toD(m.date); return d && d >= t; })) {
          targetRound = r; break;
        }
      }
      if (!targetRound && leagueRounds.length) targetRound = leagueRounds[leagueRounds.length - 1];

      const matches = [];
      leagueRounds.forEach(r => {
        (r.matches || []).forEach(m => {
          const teams = [m.home, m.away].filter(Boolean).join(" - ");
          if (txt && !teams.toLowerCase().includes(txt)) return;
          if (filterOnlyToday && m.date !== today) return;
          matches.push({ ...m, _lg: top.code, _round: r.roundNumber, _isTarget: r === targetRound });
        });
      });
      matches.sort((a, b) => matchSortKey(a) - matchSortKey(b));

      if (matches.length) groups.push({ top, matches, targetRound });
    });

    return { ok: true, groups };
  }

  /* ---------- Export schedina .txt ---------- */
  function collectSelectedMatches() {
    const { groups } = collectMatches();
    const byKey = new Map();
    groups.forEach(g => g.matches.forEach(m => byKey.set(matchKey(g.top.code, m), { m, top: g.top })));
    const out = [];
    selected.forEach(k => { if (byKey.has(k)) out.push(byKey.get(k)); });
    return out;
  }

  function buildSchedinaText(items) {
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const lines = [];
    lines.push("============================================");
    lines.push("  SCHEDINA — ComboGesss / Pengwin");
    lines.push(`  Generata: ${stamp}`);
    lines.push(`  Voci: ${items.length}`);
    lines.push("============================================");
    lines.push("");

    const byLeague = {};
    items.forEach(({ m, top }) => {
      const k = `${top.flag} ${top.name}`;
      (byLeague[k] = byLeague[k] || []).push(m);
    });

    let n = 0;
    Object.keys(byLeague).forEach(lgName => {
      lines.push(`— ${lgName} —`);
      byLeague[lgName].forEach(m => {
        n++;
        const teams = [m.home, m.away].filter(Boolean).join(" - ");
        const bits = [];
        if (m.date) bits.push(`📅 ${m.date}`);
        if (m.time) bits.push(`🕒 ${m.time}`);
        if (m.roundNumber) bits.push(`Giornata ${m.roundNumber}`);
        const res = (m.fthg !== undefined && m.ftag !== undefined && m.fthg !== "" && m.ftag !== "")
          ? `Risultato: ${m.fthg}-${m.ftag}` : "";
        lines.push(`${n}) ${teams}`);
        if (bits.length) lines.push(`   ${bits.join("  ·  ")}`);
        if (res) lines.push(`   ${res}`);
        lines.push("");
      });
    });

    lines.push("--------------------------------------------");
    lines.push("Generato da ComboGesss — sezione Pengwin");
    return lines.join("\n");
  }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportSchedinaTxt() {
    const items = collectSelectedMatches();
    if (!items.length) { alert("Seleziona almeno una partita prima di esportare."); return; }
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const fname = `schedina-pengwin-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.txt`;
    downloadText(fname, buildSchedinaText(items));
  }

  /* ---------- Rendering ---------- */
  function renderGroups(groups) {
    if (!groups.length) {
      return `<div class="pg-empty">
        <div>📭 Nessuna partita trovata con i filtri attuali.</div>
        <div class="pg-sub" style="margin-top:8px">Prova a rimuovere il filtro testo o disattivare "solo oggi".</div>
      </div>`;
    }

    return groups.map(g => {
      const selCount = g.matches.filter(m => selected.has(matchKey(g.top.code, m))).length;
      const rows = g.matches.map(m => {
        const k = matchKey(g.top.code, m);
        const isSel = selected.has(k);
        const played = m.fthg !== undefined && m.ftag !== undefined && m.fthg !== "" && m.ftag !== "";
        const teams = [m.home, m.away].filter(Boolean).join(" - ");
        const bits = [];
        if (m.date) bits.push(`📅 ${esc(m.date)}`);
        if (m.time) bits.push(`🕒 ${esc(m.time)}`);
        if (m.roundNumber) bits.push(`G.${m.roundNumber}`);
        if (played) bits.push(`<span class="pg-p-result">${esc(m.fthg)}-${esc(m.ftag)}</span>`);
        return `
          <label class="pg-partita ${isSel ? "is-selected" : ""} ${played ? "is-played" : ""}" data-pg-match="${esc(k)}">
            <input type="checkbox" class="pg-p-chk" ${isSel ? "checked" : ""}>
            <span class="pg-p-main">
              <div class="pg-p-teams">${esc(teams)}</div>
              ${bits.length ? `<div class="pg-p-meta">${bits.join("")}</div>` : ""}
            </span>
          </label>`;
      }).join("");

      return `
        <div class="pg-group">
          <div class="pg-group-title">
            <span>${g.top.flag} ${esc(g.top.name)} <span class="pg-sub" style="display:inline">· ${g.matches.length} partit${g.matches.length === 1 ? "a" : "e"}</span></span>
            ${selCount ? `<span class="pg-badge-sel">${selCount} sel.</span>` : ""}
          </div>
          <div class="pg-list">${rows}</div>
        </div>`;
    }).join("");
  }

  function draw() {
    if (!root) return;
    const { ok, groups } = collectMatches();
    const totalMatches = groups.reduce((s, g) => s + g.matches.length, 0);
    const selCount = selected.size;

    const leagueOpts = [`<option value="">Tutti i campionati</option>`]
      .concat(TOP5.map(t => `<option value="${t.code}" ${filterLeague === t.code ? "selected" : ""}>${t.flag} ${t.name}</option>`))
      .join("");

    root.innerHTML = `
      <div class="cg-card">
        <div class="pg-head">
          <div>
            <b>🐧 Pengwin — Partite dei 5 campionati</b>
            <div class="pg-sub">Serie A · Premier League · La Liga · Bundesliga · Ligue 1</div>
            <div class="pg-sub">${ok ? `Trovate <b>${totalMatches}</b> partite nei 5 campionati.` : "⚠️ Dati del palinsesto non ancora disponibili."}</div>
          </div>
          <div class="pg-toolbar">
            <input type="text" id="pg-filter-text" placeholder="🔎 Cerca squadra…" value="${esc(filterText)}">
            <select id="pg-filter-league">${leagueOpts}</select>
            <button type="button" class="pg-toggle ${filterOnlyToday ? "on" : ""}" data-pg-act="toggle-today">📅 Solo oggi</button>
            <button type="button" class="cg-btn" data-pg-act="reload">🔄 Aggiorna</button>
          </div>
        </div>
        <div class="pg-toolbar" style="margin-top:8px">
          <button type="button" class="cg-btn" data-pg-act="select-all">✅ Seleziona tutte le visibili</button>
          <button type="button" class="cg-btn" data-pg-act="clear-sel">✕ Deseleziona</button>
        </div>
      </div>

      ${ok ? `<div id="pg-groups" style="margin-top:14px">${renderGroups(groups)}</div>` : `<div class="pg-empty" style="margin-top:14px">Apri prima il Palinsesto per caricare i dati, poi torna qui.</div>`}

      ${selCount ? `
        <div class="pg-selbar">
          <span class="pg-selcount">🎟️ ${selCount} partit${selCount === 1 ? "a" : "e"} selezionat${selCount === 1 ? "a" : "e"}</span>
          <span style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="cg-btn cg-primary" data-pg-act="export-txt">💾 Esporta schedina (.txt)</button>
          </span>
        </div>` : ""}
    `;

    // Bind filtri (senza perdere focus sul testo)
    const inp = root.querySelector("#pg-filter-text");
    if (inp) {
      inp.addEventListener("input", () => { filterText = inp.value; draw(); });
      inp.focus();
      const v = inp.value; inp.setSelectionRange(v.length, v.length);
    }
    const selLg = root.querySelector("#pg-filter-league");
    if (selLg) selLg.addEventListener("change", () => { filterLeague = selLg.value; draw(); });

    lastRenderKey = JSON.stringify({ groups: groups.length, total: totalMatches, sel: selCount });
  }

  function selectAllVisible() {
    const { groups } = collectMatches();
    groups.forEach(g => g.matches.forEach(m => selected.add(matchKey(g.top.code, m))));
    draw();
  }

  /* ---------- Click handler ---------- */
  function onClick(ev) {
    const actBtn = ev.target.closest("[data-pg-act]");
    if (actBtn) {
      const act = actBtn.getAttribute("data-pg-act");
      if (act === "reload") { draw(); return; }
      if (act === "select-all") { selectAllVisible(); return; }
      if (act === "clear-sel") { selected.clear(); draw(); return; }
      if (act === "export-txt") { exportSchedinaTxt(); return; }
      if (act === "toggle-today") { filterOnlyToday = !filterOnlyToday; draw(); return; }
    }

    const partEl = ev.target.closest("[data-pg-match]");
    if (partEl && ev.target.tagName === "INPUT") {
      const k = partEl.getAttribute("data-pg-match");
      if (ev.target.checked) selected.add(k); else selected.delete(k);
      draw();
    }
  }

  window.CGPengwin = {
    render(container) {
      if (root !== container) {
        root = container;
        root.addEventListener("click", onClick);
      }
      draw();
    },
    getSummary() {
      const { ok, groups } = collectMatches();
      if (!ok) return "5 campionati";
      const n = groups.reduce((s, g) => s + g.matches.length, 0);
      const sel = selected.size;
      if (sel) return `${n} partite · ${sel} sel.`;
      return n ? `${n} partite · 5 campionati` : "Nessuna partita";
    },
    getSelected() { return Array.from(selected); },
    exportTxt: exportSchedinaTxt
  };

  draw();
})();