/* ComboGesss — Pengwin: giocate dei 5 top campionati + costruzione schedina esportabile.
   Legge pengwin.json (aggiornato in automatico da GitHub Actions). */
(function () {
  "use strict";

  const DATA_URL = "pengwin.json";
  const SEL_KEY = "combogesss_pengwin_sel";
  const TAB_KEY = "combogesss_pengwin_tab";
  let data = null, loadErr = "", loading = false, tab = "", root = null;
  let sel = loadSel();

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cap = s => String(s || "").toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  function loadSel() { try { return JSON.parse(localStorage.getItem(SEL_KEY) || "[]") || []; } catch (_) { return []; } }
  function saveSel() { try { localStorage.setItem(SEL_KEY, JSON.stringify(sel)); } catch (_) {} }
  const keyOf = (lid, m) => [lid, m.date, m.home, m.away, m.pick].join("|");
  const isSel = k => sel.some(x => x.k === k);

  const css = document.createElement("style");
  css.textContent = `
    .pg-top { display:flex; flex-wrap:wrap; align-items:center; gap:8px; justify-content:space-between; }
    .pg-upd { font-size:calc(11px * var(--cg-fs,1)); color:#86b3d8; }
    .pg-tabs { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }
    .pg-tab { padding:6px 12px; border-radius:999px; border:1px solid rgba(56,189,248,.35); background:rgba(10,38,74,.8); color:#cfe8ff; font-size:calc(12px * var(--cg-fs,1)); font-weight:700; cursor:pointer; }
    .pg-tab.on { background:linear-gradient(135deg,#0891b2,#2563eb); color:#fff; border-color:#67e8f9; box-shadow:0 0 14px rgba(34,211,238,.3); }
    .pg-tab b { margin-left:5px; padding:0 6px; border-radius:999px; background:#fbbf24; color:#1b1300; font-size:.85em; }
    .pg-day { margin:14px 2px 6px; font-size:calc(11px * var(--cg-fs,1)); text-transform:uppercase; letter-spacing:.08em; color:#67e8f9; font-weight:800; }
    .pg-m { display:flex; align-items:center; gap:10px; padding:10px 12px; margin-bottom:8px; border-radius:12px; cursor:pointer; user-select:none;
            background:rgba(7,26,54,.72); border:1px solid rgba(56,189,248,.22); transition:border-color .15s, background .15s; }
    .pg-m:hover { border-color:#22d3ee; }
    .pg-m.on { border-color:#fbbf24; background:rgba(251,191,36,.10); box-shadow:0 0 14px rgba(251,191,36,.18); }
    .pg-m.past { opacity:.5; }
    .pg-chk { flex:0 0 22px; height:22px; border-radius:7px; border:2px solid #38bdf8; display:flex; align-items:center; justify-content:center; font-size:14px; color:#1b1300; }
    .pg-m.on .pg-chk { background:#fbbf24; border-color:#fbbf24; }
    .pg-time { flex:0 0 46px; font-size:calc(12px * var(--cg-fs,1)); color:#86b3d8; font-variant-numeric:tabular-nums; }
    .pg-teams { flex:1; min-width:0; font-weight:700; font-size:calc(14px * var(--cg-fs,1)); line-height:1.25; }
    .pg-teams span { color:#5a7fa3; font-weight:600; margin:0 4px; }
    .pg-pick { flex:0 0 auto; max-width:46%; text-align:center; padding:5px 10px; border-radius:9px; font-weight:800; font-size:calc(12px * var(--cg-fs,1)); color:#a5f3fc; background:rgba(34,211,238,.12); border:1px solid rgba(34,211,238,.4); }
    @media (max-width:520px) { .pg-m { flex-wrap:wrap; } .pg-pick { max-width:100%; margin-left:32px; } .pg-time { flex-basis:auto; } }
    .pg-slip h3 { margin:0 0 8px; font-family:Orbitron,sans-serif; font-size:calc(15px * var(--cg-fs,1)); color:#fbbf24; letter-spacing:.05em; }
    .pg-sl { display:flex; align-items:center; gap:8px; padding:7px 0; border-bottom:1px solid rgba(56,189,248,.15); font-size:calc(13px * var(--cg-fs,1)); }
    .pg-sl:last-child { border-bottom:0; }
    .pg-sl .l { font-size:calc(10px * var(--cg-fs,1)); color:#86b3d8; text-transform:uppercase; }
    .pg-sl .p { margin-left:auto; color:#fbbf24; font-weight:800; text-align:right; }
    .pg-x { background:none; border:0; color:#f87171; font-size:18px; cursor:pointer; padding:0 4px; }
    .pg-bar { position:sticky; bottom:calc(env(safe-area-inset-bottom,0px) + 8px); z-index:20; display:flex; align-items:center; gap:8px; padding:10px 12px; margin-top:10px; border-radius:14px;
              background:rgba(4,17,42,.94); border:1px solid rgba(251,191,36,.5); backdrop-filter:blur(8px); }
    .pg-bar .n { font-weight:800; color:#fbbf24; margin-right:auto; font-size:calc(13px * var(--cg-fs,1)); }
    .pg-empty { text-align:center; padding:26px 10px; color:#86b3d8; font-size:calc(13px * var(--cg-fs,1)); }
    .pg-link { color:#67e8f9; font-size:calc(11px * var(--cg-fs,1)); text-decoration:underline; }
  `;
  document.head.appendChild(css);

  /* ---------- Dati ---------- */
  async function load(force) {
    if (loading) return;
    loading = true; loadErr = "";
    try {
      const r = await fetch(DATA_URL + "?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status === 404 ? "pengwin.json non ancora generato" : "errore " + r.status);
      data = await r.json();
      if (!data.leagues || !data.leagues.length) throw new Error("nessun campionato nel file");
    } catch (e) { loadErr = e.message || String(e); }
    loading = false;
    if (root) draw();
  }

  function kickoff(m) {
    const mm = /^(\d{2})\/(\d{2})$/.exec(m.date || ""), tt = /^(\d{2}):(\d{2})$/.exec(m.time || "00:00");
    if (!mm) return null;
    const up = data && data.updated ? new Date(data.updated) : new Date();
    let y = up.getFullYear();
    if (+mm[2] < 6 && up.getMonth() >= 7) y++;       // giornate a cavallo d'anno
    return new Date(y, +mm[2] - 1, +mm[1], tt ? +tt[1] : 0, tt ? +tt[2] : 0);
  }
  function fmtUpd(iso) {
    if (!iso) return "";
    const d = new Date(iso); if (isNaN(d)) return "";
    return d.toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  /* ---------- Rendering ---------- */
  function draw() {
    if (!root) return;
    if (!data) {
      root.innerHTML = `<div class="cg-card pg-empty">${loadErr ? "⚠️ " + esc(loadErr) + "<br><br><button class=\"cg-btn\" data-pg=\"reload\">🔄 Riprova</button>" : "Caricamento giocate Pengwin…"}</div>`;
      return;
    }
    const L = data.leagues;
    if (!tab || !L.some(l => l.id === tab)) tab = (function () { try { return localStorage.getItem(TAB_KEY); } catch (_) { return ""; } })() || L[0].id;
    if (!L.some(l => l.id === tab)) tab = L[0].id;
    const cur = L.find(l => l.id === tab);
    const cnt = id => sel.filter(x => x.lid === id).length;

    const tabs = L.map(l => `<button type="button" class="pg-tab ${l.id === tab ? "on" : ""}" data-pg="tab" data-id="${esc(l.id)}">${esc(l.name)}${cnt(l.id) ? `<b>${cnt(l.id)}</b>` : ""}</button>`).join("");

    let days = "", lastDay = null;
    const now = Date.now();
    cur.matches.forEach((m, i) => {
      if (m.date !== lastDay) { lastDay = m.date; days += `<div class="pg-day">📅 ${esc(m.date || "—")}</div>`; }
      const k = keyOf(cur.id, m), on = isSel(k), ko = kickoff(m);
      const past = ko && ko.getTime() + 105 * 60000 < now;
      days += `<div class="pg-m ${on ? "on" : ""} ${past ? "past" : ""}" data-pg="toggle" data-i="${i}">
        <div class="pg-chk">${on ? "✓" : ""}</div>
        <div class="pg-time">${esc(m.time)}</div>
        <div class="pg-teams">${esc(cap(m.home))}<span>–</span>${esc(cap(m.away))}</div>
        <div class="pg-pick">${esc(m.pick || "—")}</div></div>`;
    });

    root.innerHTML = `
      <div class="cg-card">
        <div class="pg-top">
          <div><b>${esc(cur.name)}</b>${cur.round ? ` · ${cur.round}ª giornata` : ""}
            ${cur.image ? ` · <a class="pg-link" href="${esc(cur.image)}" target="_blank" rel="noopener">immagine originale</a>` : ""}</div>
          <div class="cg-row" style="margin:0">
            <button type="button" class="cg-btn" data-pg="all">Tutte</button>
            <button type="button" class="cg-btn" data-pg="none">Nessuna</button>
            <button type="button" class="cg-btn" data-pg="reload">🔄</button>
          </div>
        </div>
        <div class="pg-upd">Ultimo aggiornamento: ${esc(fmtUpd(cur.fetched || data.updated))}${loadErr ? " · ⚠️ " + esc(loadErr) : ""}</div>
        <div class="pg-tabs">${tabs}</div>
      </div>
      <div>${days || '<div class="pg-empty">Nessuna partita per questo campionato.</div>'}</div>
      ${slipHtml()}`;
  }

  function slipHtml() {
    if (!sel.length) return `<div class="cg-card pg-empty" id="pg-slip">🎟️ Tocca le partite per costruire la tua schedina.</div>`;
    const byL = {};
    sel.forEach(x => (byL[x.league] = byL[x.league] || []).push(x));
    const rows = Object.keys(byL).map(n => byL[n].map(x =>
      `<div class="pg-sl"><div><div class="l">${esc(n)} · ${esc(x.date)} ${esc(x.time)}</div>${esc(cap(x.home))} – ${esc(cap(x.away))}</div>
       <div class="p">${esc(x.pick)}</div><button class="pg-x" data-pg="rm" data-k="${esc(x.k)}" aria-label="Rimuovi">✕</button></div>`).join("")).join("");
    return `<div class="cg-card pg-slip" id="pg-slip"><h3>🎟️ Schedina Pengwin (${sel.length})</h3>${rows}
      <div class="cg-row">
        <button class="cg-btn cg-primary" data-pg="copy">📋 Copia testo</button>
        <button class="cg-btn cg-primary" data-pg="img">🖼️ Scarica immagine</button>
        <button class="cg-btn" data-pg="share">📤 Condividi</button>
        <button class="cg-btn cg-danger" data-pg="clear">🗑️ Svuota</button>
      </div></div>
      <div class="pg-bar"><span class="n">🎟️ ${sel.length} ${sel.length === 1 ? "giocata" : "giocate"}</span>
        <button class="cg-btn" data-pg="goslip">Vedi</button><button class="cg-btn cg-primary" data-pg="copy">📋 Copia</button></div>`;
  }

  /* ---------- Esportazione ---------- */
  function slipText() {
    const byL = {};
    sel.forEach(x => (byL[x.league] = byL[x.league] || []).push(x));
    const out = ["🐧 Schedina Pengwin", ""];
    Object.keys(byL).forEach(n => {
      out.push(n);
      byL[n].forEach(x => out.push(`• ${x.date} ${x.time} ${cap(x.home)} - ${cap(x.away)} → ${x.pick}`));
      out.push("");
    });
    out.push(`${sel.length} ${sel.length === 1 ? "giocata" : "giocate"} · ComboGesss`);
    return out.join("\n");
  }

  function slipCanvas() {
    const W = 1080, pad = 48, rowH = 84, head = 150, foot = 70;
    const byL = {}; sel.forEach(x => (byL[x.league] = byL[x.league] || []).push(x));
    const names = Object.keys(byL);
    const H = head + names.length * 54 + sel.length * rowH + foot;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#04112a"); bg.addColorStop(1, "#0a3a6b");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textBaseline = "middle";
    g.fillStyle = "#fbbf24"; g.font = "800 46px 'Exo 2', system-ui, sans-serif"; g.fillText("🐧 SCHEDINA PENGWIN", pad, 62);
    g.fillStyle = "#86b3d8"; g.font = "500 24px 'Exo 2', system-ui, sans-serif";
    g.fillText(new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }) + " · " + sel.length + (sel.length === 1 ? " giocata" : " giocate"), pad, 112);
    let y = head;
    const fit = (t, max) => { while (g.measureText(t).width > max && t.length > 4) t = t.slice(0, -2); return t; };
    names.forEach(n => {
      g.fillStyle = "#67e8f9"; g.font = "800 24px 'Exo 2', system-ui, sans-serif"; g.fillText(n.toUpperCase(), pad, y + 24); y += 54;
      byL[n].forEach(x => {
        g.fillStyle = "rgba(255,255,255,.07)"; g.beginPath(); g.roundRect(pad, y, W - pad * 2, rowH - 10, 16); g.fill();
        g.fillStyle = "#86b3d8"; g.font = "600 22px 'Exo 2', system-ui, sans-serif"; g.fillText(`${x.date} ${x.time}`, pad + 20, y + 37);
        g.fillStyle = "#fff"; g.font = "700 30px 'Exo 2', system-ui, sans-serif";
        g.fillText(fit(`${cap(x.home)} – ${cap(x.away)}`, 520), pad + 170, y + 37);
        g.fillStyle = "#fbbf24"; g.font = "800 28px 'Exo 2', system-ui, sans-serif"; g.textAlign = "right";
        g.fillText(fit(x.pick, 260), W - pad - 20, y + 37); g.textAlign = "left";
        y += rowH;
      });
    });
    g.fillStyle = "#5a7fa3"; g.font = "500 20px 'Exo 2', system-ui, sans-serif"; g.fillText("ComboGesss · giocate Pengwin", pad, H - 32);
    return c;
  }
  const blobOf = c => new Promise(r => c.toBlob(r, "image/png"));
  function toast(msg) {
    const t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:999;background:#0b3a6b;color:#fff;padding:9px 16px;border-radius:12px;font:700 13px 'Exo 2',sans-serif;border:1px solid #67e8f9";
    document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
  }
  async function copyText() {
    const t = slipText();
    try { await navigator.clipboard.writeText(t); toast("Schedina copiata ✓"); }
    catch (_) { window.prompt("Copia la schedina:", t); }
  }
  async function dlImage() {
    const b = await blobOf(slipCanvas()); const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = "schedina-pengwin.png"; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function shareSlip() {
    try {
      const b = await blobOf(slipCanvas()), f = new File([b], "schedina-pengwin.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: slipText() }); return; }
      if (navigator.share) { await navigator.share({ text: slipText() }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    copyText();
  }

  /* ---------- Eventi ---------- */
  function onClick(ev) {
    const el = ev.target.closest("[data-pg]"); if (!el || !data) { if (el && el.dataset.pg === "reload") load(true); return; }
    const a = el.dataset.pg, cur = data.leagues.find(l => l.id === tab);
    if (a === "tab") { tab = el.dataset.id; try { localStorage.setItem(TAB_KEY, tab); } catch (_) {} draw(); }
    else if (a === "toggle") {
      const m = cur.matches[+el.dataset.i], k = keyOf(cur.id, m);
      sel = isSel(k) ? sel.filter(x => x.k !== k) : sel.concat([{ k, lid: cur.id, league: cur.name, date: m.date, time: m.time, home: m.home, away: m.away, pick: m.pick }]);
      saveSel(); const y = window.scrollY; draw(); window.scrollTo(0, y);
    }
    else if (a === "all") { cur.matches.forEach(m => { const k = keyOf(cur.id, m); if (!isSel(k)) sel.push({ k, lid: cur.id, league: cur.name, date: m.date, time: m.time, home: m.home, away: m.away, pick: m.pick }); }); saveSel(); draw(); }
    else if (a === "none") { sel = sel.filter(x => x.lid !== cur.id); saveSel(); draw(); }
    else if (a === "rm") { sel = sel.filter(x => x.k !== el.dataset.k); saveSel(); draw(); }
    else if (a === "clear") { if (confirm("Svuotare la schedina?")) { sel = []; saveSel(); draw(); } }
    else if (a === "reload") load(true);
    else if (a === "copy") copyText();
    else if (a === "img") dlImage();
    else if (a === "share") shareSlip();
    else if (a === "goslip") { const s = document.getElementById("pg-slip"); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }

  window.CGPengwin = {
    render(container) {
      if (root !== container) { root = container; root.addEventListener("click", onClick); }
      draw(); load(true);
    },
    getSummary() {
      if (!data) return loadErr ? "Giocate non disponibili" : "Caricamento…";
      const r = (data.leagues.find(l => l.id === "I1") || data.leagues[0]).round;
      return `${data.leagues.length} campionati${r ? " · Serie A " + r + "ª giornata" : ""}${sel.length ? " · " + sel.length + " selezionate" : ""}`;
    }
  };
  load(false);   // precarica per il riepilogo in Home
})();
