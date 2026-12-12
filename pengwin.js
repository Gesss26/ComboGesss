/* ComboGesss — Pengwin: elenco delle partite settimanali (da ./Pengwin/partite.json)
   + selezione partite e esportazione della Schedina in file di testo.
   NESSUNA immagine viene più mostrata: solo le partite. */
(function () {
  "use strict";

  const IMG_DIR = "./Pengwin";
  const META_URL = `${IMG_DIR}/partite.json`;

  let root = null;
  let ver = Date.now();
  let metaMap = {};          // num -> { partite: [...] } da partite.json
  let metaLoaded = false;
  let metaError = "";
  let selected = new Set();  // chiavi selezionate: "part:<num>:<idx>"

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const css = document.createElement("style");
  css.textContent = `
    .pg-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
    .pg-sub { font-size:calc(12px * var(--cg-fs,1)); color:#86b3d8; margin-top:4px; }
    .pg-group { margin-top:14px; }
    .pg-group-title { font-size:calc(13px * var(--cg-fs,1)); font-weight:800; color:#67e8f9;
      border-bottom:1px solid rgba(56,189,248,.25); padding-bottom:5px; margin-bottom:8px;
      display:flex; align-items:center; justify-content:space-between; gap:8px; }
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
    .pg-partita .pg-p-pick { font-weight:800; color:#fbbf24; }
    .pg-partita .pg-p-odds { color:#34d399; font-weight:800; }
    .pg-partita .pg-p-note { font-size:calc(10px * var(--cg-fs,1)); color:#7dd3fc; font-style:italic; }
    .pg-empty { padding:18px; text-align:center; color:#86b3d8; font-size:calc(12px * var(--cg-fs,1));
      border:1px dashed rgba(56,189,248,.3); border-radius:12px; }
    .pg-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:14px; }
    .pg-selbar { position:sticky; bottom:0; z-index:20; background:rgba(4,17,42,.96);
      border-top:1px solid rgba(56,189,248,.35); padding:10px 12px; display:flex;
      align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;
      border-radius:12px; margin-top:14px; }
    .pg-selbar .pg-selcount { font-size:calc(12px * var(--cg-fs,1)); color:#e6f4ff; font-weight:700; }
    .pg-err { color:#fca5a5; font-size:calc(12px * var(--cg-fs,1)); margin-top:6px; }
    .pg-toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:12px; }
    .pg-toolbar input[type=text] { background:rgba(2,12,30,.8); color:#e6f4ff;
      border:1px solid rgba(56,189,248,.3); border-radius:8px; padding:6px 9px;
      font-size:calc(12px * var(--cg-fs,1)); font-family:inherit; flex:1 1 180px; min-width:0; }
  `;
  document.head.appendChild(css);

  /* ---------- Caricamento metadati partite ---------- */
  async function loadMeta() {
    metaError = "";
    try {
      const r = await fetch(`${META_URL}?t=${ver}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      metaMap = {};
      if (Array.isArray(j.images)) {
        j.images.forEach(it => { if (it && it.num) metaMap[it.num] = it; });
      } else if (Array.isArray(j)) {
        j.forEach(it => { if (it && it.num) metaMap[it.num] = it; });
      } else {
        Object.keys(j).forEach(k => { metaMap[Number(k)] = j[k]; });
      }
      metaLoaded = true;
    } catch (e) {
      metaLoaded = false;
      metaMap = {};
      metaError = e && e.message ? e.message : "impossibile caricare partite.json";
    }
  }

  /* ---------- Schedina (integrazione opzionale con CGSchedina) ---------- */
  function buildItemFromPartita(num, idx, p) {
    return {
      source: "pengwin",
      image: num,
      index: idx,
      label: p.label || `${p.home || ""} - ${p.away || ""}`.trim(),
      home: p.home || "",
      away: p.away || "",
      date: p.date || "",
      time: p.time || "",
      pick: p.pick || "",
      odds: Number(p.odds) || null,
      note: p.note || ""
    };
  }

  function collectSelectedItems() {
    const items = [];
    selected.forEach(k => {
      const m = k.match(/^part:(\d+):(\d+)$/);
      if (!m) return;
      const num = Number(m[1]), idx = Number(m[2]);
      const meta = metaMap[num] || {};
      const partite = Array.isArray(meta.partite) ? meta.partite : [];
      if (partite[idx]) items.push(buildItemFromPartita(num, idx, partite[idx]));
    });
    return items;
  }

  /* ---------- Export schedina in file di testo ---------- */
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

    let totOdds = 1;
    let hasOdds = true;

    items.forEach((it, i) => {
      const teams = [it.home, it.away].filter(Boolean).join(" - ") || it.label || `Partita ${i + 1}`;
      lines.push(`${i + 1}) ${teams}`);
      const meta = [];
      if (it.date) meta.push(`Data: ${it.date}`);
      if (it.time) meta.push(`Ora: ${it.time}`);
      if (meta.length) lines.push(`   ${meta.join("  ·  ")}`);
      if (it.pick) lines.push(`   Giocata: ${it.pick}`);
      if (it.odds && it.odds > 1) {
        lines.push(`   Quota: ${it.odds.toFixed(2)}`);
        totOdds *= it.odds;
      } else {
        hasOdds = false;
      }
      if (it.note) lines.push(`   Note: ${it.note}`);
      lines.push(`   [Pengwin #${it.image}]`);
      lines.push("");
    });

    lines.push("--------------------------------------------");
    if (hasOdds && items.length) {
      lines.push(`QUOTA TOTALE (prodotto): ${totOdds.toFixed(2)}`);
    } else {
      lines.push("QUOTA TOTALE: n/d (alcune voci senza quota)");
    }
    lines.push("--------------------------------------------");
    lines.push("");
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
    const items = collectSelectedItems();
    if (!items.length) { alert("Seleziona almeno una partita prima di esportare."); return; }
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const fname = `schedina-pengwin-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.txt`;
    downloadText(fname, buildSchedinaText(items));
  }

  /* ---------- Rendering ---------- */
  function renderGroups() {
    // Raggruppa per immagine/giocata (num). Se non ci sono metadati, mostra messaggio.
    const nums = Object.keys(metaMap)
      .map(Number)
      .filter(n => metaMap[n] && Array.isArray(metaMap[n].partite) && metaMap[n].partite.length)
      .sort((a, b) => a - b);

    if (!metaLoaded) {
      return `<div class="pg-empty">
        <div>⚠️ Impossibile caricare <b>${esc(META_URL)}</b>${metaError ? ` <br><small>(${esc(metaError)})</small>` : ""}</div>
        <div class="pg-sub" style="margin-top:8px">Assicurati che il file <b>Pengwin/partite.json</b> esista e sia raggiungibile.</div>
      </div>`;
    }
    if (!nums.length) {
      return `<div class="pg-empty">
        <div>📭 Nessuna partita disponibile in <b>${esc(META_URL)}</b>.</div>
        <div class="pg-sub" style="margin-top:8px">Aggiungi partite nel file JSON per vederle qui.</div>
      </div>`;
    }

    return nums.map(num => {
      const meta = metaMap[num] || {};
      const partite = meta.partite || [];
      const title = meta.title || `Giocata ${num}`;
      const selCount = partite.filter((_, i) => selected.has(`part:${num}:${i}`)).length;

      const rows = partite.map((p, i) => {
        const isSel = selected.has(`part:${num}:${i}`);
        const teams = [p.home, p.away].filter(Boolean).join(" - ") || (p.label || `Partita ${i + 1}`);
        const metaBits = [];
        if (p.date) metaBits.push(`📅 ${esc(p.date)}`);
        if (p.time) metaBits.push(`🕒 ${esc(p.time)}`);
        if (p.pick) metaBits.push(`<span class="pg-p-pick">🎯 ${esc(p.pick)}</span>`);
        if (p.odds) metaBits.push(`<span class="pg-p-odds">@ ${esc(p.odds)}</span>`);
        return `
          <label class="pg-partita ${isSel ? "is-selected" : ""}" data-pg-part="${num}:${i}">
            <input type="checkbox" class="pg-p-chk" ${isSel ? "checked" : ""}>
            <span class="pg-p-main">
              <div class="pg-p-teams">${esc(teams)}</div>
              ${metaBits.length ? `<div class="pg-p-meta">${metaBits.join("")}</div>` : ""}
              ${p.note ? `<div class="pg-p-note">${esc(p.note)}</div>` : ""}
            </span>
          </label>`;
      }).join("");

      return `
        <div class="pg-group">
          <div class="pg-group-title">
            <span>🐧 ${esc(title)} <span class="pg-sub" style="display:inline">· ${partite.length} partit${partite.length === 1 ? "a" : "e"}</span></span>
            ${selCount ? `<span class="pg-badge-sel" style="background:rgba(251,191,36,.18);color:#fbbf24;border:1px solid rgba(251,191,36,.45);border-radius:999px;padding:1px 8px;font-size:calc(10px * var(--cg-fs,1));font-weight:800">${selCount} sel.</span>` : ""}
          </div>
          <div class="pg-list">${rows}</div>
        </div>`;
    }).join("");
  }

  function draw() {
    if (!root) return;
    const selCount = selected.size;

    root.innerHTML = `
      <div class="cg-card">
        <div class="pg-head">
          <div>
            <b>🐧 Pengwin — Partite settimanali</b>
            <div class="pg-sub">Sorgente: <b>${esc(META_URL)}</b> ${metaLoaded ? "· caricato ✓" : "· non caricato"}</div>
            <div class="pg-sub">Seleziona le partite che vuoi inserire nella schedina, poi esporta il file di testo.</div>
          </div>
          <div class="pg-toolbar">
            <button type="button" class="cg-btn" data-pg-act="reload">🔄 Ricarica partite</button>
            <button type="button" class="cg-btn" data-pg-act="select-all">✅ Seleziona tutte</button>
            <button type="button" class="cg-btn" data-pg-act="clear-sel">✕ Deseleziona</button>
          </div>
        </div>
        ${metaError ? `<div class="pg-err">⚠️ ${esc(metaError)}</div>` : ""}
      </div>

      <div id="pg-groups" style="margin-top:14px">${renderGroups()}</div>

      ${selCount ? `
        <div class="pg-selbar">
          <span class="pg-selcount">🎟️ ${selCount} partit${selCount === 1 ? "a" : "e"} selezionat${selCount === 1 ? "a" : "e"}</span>
          <span style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="cg-btn cg-primary" data-pg-act="export-txt">💾 Esporta schedina (.txt)</button>
          </span>
        </div>` : ""}
    `;
  }

  function reloadAll() {
    ver = Date.now();
    metaLoaded = false;
    metaError = "";
    metaMap = {};
    draw();
    loadMeta().then(() => draw());
  }

  function selectAll() {
    Object.keys(metaMap).forEach(num => {
      const partite = (metaMap[num] && Array.isArray(metaMap[num].partite)) ? metaMap[num].partite : [];
      partite.forEach((_, i) => selected.add(`part:${num}:${i}`));
    });
    draw();
  }

  /* ---------- Gestione click ---------- */
  function onClick(ev) {
    // Azioni toolbar / selbar
    const actBtn = ev.target.closest("[data-pg-act]");
    if (actBtn) {
      const act = actBtn.getAttribute("data-pg-act");
      if (act === "reload") { reloadAll(); return; }
      if (act === "select-all") { selectAll(); return; }
      if (act === "clear-sel") { selected.clear(); draw(); return; }
      if (act === "export-txt") { exportSchedinaTxt(); return; }
    }

    // Checkbox partita (gestito dalla label + input)
    const partEl = ev.target.closest("[data-pg-part]");
    if (partEl && ev.target.tagName === "INPUT") {
      const key = partEl.getAttribute("data-pg-part");
      const [numS, idxS] = key.split(":");
      const k = `part:${Number(numS)}:${Number(idxS)}`;
      if (ev.target.checked) selected.add(k); else selected.delete(k);
      partEl.classList.toggle("is-selected", ev.target.checked);
      updateSelBar();
    }
  }

  function updateSelBar() {
    if (!root) return;
    // ridisegna per aggiornare badge gruppo + selbar
    draw();
  }

  window.CGPengwin = {
    render(container) {
      if (root !== container) {
        root = container;
        root.addEventListener("click", onClick);
      }
      reloadAll();
    },
    getSummary() {
      if (!metaLoaded) return "Partite Pengwin";
      let n = 0;
      Object.keys(metaMap).forEach(num => {
        const p = (metaMap[num] && Array.isArray(metaMap[num].partite)) ? metaMap[num].partite : [];
        n += p.length;
      });
      const sel = selected.size;
      if (sel) return `${n} partite · ${sel} sel.`;
      return n ? `${n} partite` : "Nessuna partita";
    },
    getSelected() { return Array.from(selected); },
    /** API pubblica per esportare via codice */
    exportTxt: exportSchedinaTxt
  };

  // Avvio automatico (come prima: la home chiama render, ma se il root non c'è non fa nulla)
  reloadAll();
})();