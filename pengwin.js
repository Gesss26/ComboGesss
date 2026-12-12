/* ComboGesss — Pengwin: galleria delle 5 immagini settimanali da ./Pengwin/
   + selezione partite/giocate per la Schedina */
(function () {
  "use strict";

  const IMG_DIR = "./Pengwin";
  const IMG_EXT = "png";
  const IMG_COUNT = 5;
  const META_URL = `${IMG_DIR}/partite.json`;

  const SLOTS = Array.from({ length: IMG_COUNT }, (_, idx) => {
    const num = idx + 1;
    return {
      num,
      title: `Partita / Giocata ${num}`,
      src: `${IMG_DIR}/${num}.${IMG_EXT}`
    };
  });

  let root = null;
  let ver = Date.now();
  let loadedMap = {};        // num -> true|false (immagine caricata?)
  let metaMap = {};          // num -> { partite: [...] } da partite.json
  let metaLoaded = false;
  let selected = new Set();  // chiavi selezionate: "img:<num>" oppure "part:<num>:<idx>"
  let lightboxSrc = "";
  let lightboxTitle = "";

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const css = document.createElement("style");
  css.textContent = `
    .pg-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
    .pg-sub { font-size:calc(12px * var(--cg-fs,1)); color:#86b3d8; margin-top:4px; }
    .pg-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px; margin-top:12px; }
    .pg-card { background:rgba(7,26,54,.78); border:1px solid rgba(56,189,248,.24); border-radius:14px; overflow:hidden; display:flex; flex-direction:column; transition:border-color .15s, transform .15s; }
    .pg-card:hover { border-color:#22d3ee; transform:translateY(-1px); }
    .pg-card.is-selected { border-color:#fbbf24; box-shadow:0 0 18px rgba(251,191,36,.35); }
    .pg-card-top { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:9px 12px; border-bottom:1px solid rgba(56,189,248,.14); font-size:calc(12px * var(--cg-fs,1)); font-weight:800; color:#67e8f9; }
    .pg-thumb-wrap { position:relative; background:rgba(2,12,30,.75); min-height:170px; display:flex; align-items:center; justify-content:center; cursor:zoom-in; }
    .pg-thumb { width:100%; height:auto; display:block; object-fit:contain; max-height:360px; }
    .pg-missing { padding:24px 14px; text-align:center; color:#86b3d8; font-size:calc(12px * var(--cg-fs,1)); }
    .pg-card-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; font-size:calc(11px * var(--cg-fs,1)); color:#86b3d8; flex-wrap:wrap; }
    .pg-link { color:#67e8f9; text-decoration:underline; }
    .pg-partite { padding:8px 12px; border-top:1px dashed rgba(56,189,248,.2); display:flex; flex-direction:column; gap:6px; }
    .pg-partita { display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:8px; background:rgba(2,12,30,.6); border:1px solid rgba(56,189,248,.18); font-size:calc(11px * var(--cg-fs,1)); color:#d7ecff; cursor:pointer; }
    .pg-partita.is-selected { border-color:#fbbf24; background:rgba(251,191,36,.12); }
    .pg-partita .pg-p-chk { width:16px; height:16px; accent-color:#fbbf24; flex:0 0 auto; }
    .pg-partita .pg-p-main { flex:1 1 auto; min-width:0; }
    .pg-partita .pg-p-teams { font-weight:700; color:#e6f4ff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pg-partita .pg-p-meta { font-size:calc(10px * var(--cg-fs,1)); color:#86b3d8; }
    .pg-actions { display:flex; gap:8px; flex-wrap:wrap; padding:8px 12px; border-top:1px solid rgba(56,189,248,.14); }
    .pg-badge-sel { background:rgba(251,191,36,.18); color:#fbbf24; border:1px solid rgba(251,191,36,.45); border-radius:999px; padding:1px 8px; font-size:calc(10px * var(--cg-fs,1)); font-weight:800; }
    .pg-selbar { position:sticky; bottom:0; z-index:20; background:rgba(4,17,42,.95); border-top:1px solid rgba(56,189,248,.35); padding:10px 12px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; border-radius:12px; margin-top:14px; }
    .pg-selbar .pg-selcount { font-size:calc(12px * var(--cg-fs,1)); color:#e6f4ff; font-weight:700; }
    .pg-lb { position:fixed; inset:0; z-index:120; background:rgba(2,10,24,.92); backdrop-filter:blur(6px); display:none; flex-direction:column; align-items:center; justify-content:center; padding:16px; box-sizing:border-box; }
    .pg-lb.open { display:flex; }
    .pg-lb-bar { width:100%; max-width:960px; display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px; color:#e6f4ff; font-weight:800; }
    .pg-lb img { max-width:100%; max-height:82vh; border-radius:12px; border:1px solid rgba(103,232,249,.35); box-shadow:0 16px 40px rgba(0,0,0,.65); }
  `;
  document.head.appendChild(css);

  function ensureLightbox() {
    let lb = document.getElementById("pg-lightbox");
    if (lb) return lb;
    lb = document.createElement("div");
    lb.id = "pg-lightbox";
    lb.className = "pg-lb";
    lb.innerHTML = `
      <div class="pg-lb-bar">
        <span id="pg-lb-title"></span>
        <button type="button" class="cg-btn" id="pg-lb-close">✕ Chiudi</button>
      </div>
      <img id="pg-lb-img" alt="">
    `;
    lb.addEventListener("click", e => {
      if (e.target === lb || e.target.id === "pg-lb-close") closeLightbox();
    });
    document.body.appendChild(lb);
    return lb;
  }

  function openLightbox(src, title) {
    lightboxSrc = src;
    lightboxTitle = title;
    const lb = ensureLightbox();
    lb.querySelector("#pg-lb-title").textContent = title;
    const img = lb.querySelector("#pg-lb-img");
    img.src = src;
    img.alt = title;
    lb.classList.add("open");
  }

  function closeLightbox() {
    lightboxSrc = "";
    lightboxTitle = "";
    const lb = document.getElementById("pg-lightbox");
    if (lb) lb.classList.remove("open");
  }

  /* ---------- Caricamento metadati partite (opzionale) ---------- */
  async function loadMeta() {
    try {
      const r = await fetch(`${META_URL}?t=${ver}`, { cache: "no-store" });
      if (!r.ok) throw new Error("no meta");
      const j = await r.json();
      // Formato atteso:
      // { "1": { "partite": [ { home, away, date, time, pick, odds } ] }, ... }
      // oppure { "images": [ { num, partite: [...] } ] }
      metaMap = {};
      if (Array.isArray(j.images)) {
        j.images.forEach(it => { if (it && it.num) metaMap[it.num] = it; });
      } else {
        Object.keys(j).forEach(k => { metaMap[Number(k)] = j[k]; });
      }
      metaLoaded = true;
    } catch (_) {
      metaLoaded = false;
      metaMap = {};
    }
  }

  /* ---------- Schedina ---------- */
  function schedinaAvailable() {
    return !!(window.CGSchedina && typeof window.CGSchedina.addItems === "function");
  }

  function addToSchedina(items) {
    if (!items || !items.length) return;
    if (!schedinaAvailable()) {
      // Fallback: aggiunge al formato interno se esiste, altrimenti avvisa
      if (window.CGSchedina && typeof window.CGSchedina.open === "function") {
        window.CGSchedina.open();
        // riprova tra un attimo
        setTimeout(() => addToSchedina(items), 300);
        return;
      }
      alert("Modulo Schedina non disponibile. Apri prima la Schedina.");
      return;
    }
    try {
      window.CGSchedina.addItems(items);
      alert(`✅ Aggiunte ${items.length} voci alla Schedina.`);
      selected.clear();
      draw();
    } catch (e) {
      alert("Errore nell'aggiunta alla Schedina: " + (e && e.message ? e.message : e));
    }
  }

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

  function buildItemFromImage(num) {
    const slot = SLOTS.find(s => s.num === num);
    return {
      source: "pengwin",
      image: num,
      whole: true,
      label: slot ? slot.title : `Giocata ${num}`,
      imageUrl: `${IMG_DIR}/${num}.${IMG_EXT}`
    };
  }

  /* ---------- Rendering ---------- */
  function draw() {
    if (!root) return;
    const available = SLOTS.filter(s => loadedMap[s.num] === true);
    const allChecked = SLOTS.every(s => loadedMap[s.num] !== undefined);

    const cardsHtml = SLOTS.map(s => {
      const state = loadedMap[s.num];
      const url = `${s.src}?t=${ver}`;
      const meta = metaMap[s.num] || {};
      const partite = Array.isArray(meta.partite) ? meta.partite : [];
      const imgSelected = selected.has(`img:${s.num}`);
      const selCount = partite.filter((_, i) => selected.has(`part:${s.num}:${i}`)).length;

      if (state === false) {
        return `
          <div class="pg-card">
            <div class="pg-card-top"><span>#${s.num} · ${esc(s.title)}</span><span>Non caricata</span></div>
            <div class="pg-missing">File <b>${esc(s.src)}</b> non ancora presente nella cartella <b>Pengwin/</b>.</div>
          </div>`;
      }

      const partiteHtml = partite.length ? `
        <div class="pg-partite">
          <div class="pg-sub" style="margin:0 0 4px">Partite in questa giocata:</div>
          ${partite.map((p, i) => {
            const isSel = selected.has(`part:${s.num}:${i}`);
            const teams = [p.home, p.away].filter(Boolean).join(" - ") || (p.label || `Partita ${i + 1}`);
            const meta2 = [p.date, p.time, p.pick, p.odds ? ("@" + p.odds) : ""].filter(Boolean).join(" · ");
            return `
              <label class="pg-partita ${isSel ? "is-selected" : ""}" data-pg-part="${s.num}:${i}">
                <input type="checkbox" class="pg-p-chk" ${isSel ? "checked" : ""}>
                <span class="pg-p-main">
                  <span class="pg-p-teams">${esc(teams)}</span>
                  ${meta2 ? `<span class="pg-p-meta">${esc(meta2)}</span>` : ""}
                </span>
              </label>`;
          }).join("")}
        </div>` : "";

      return `
        <div class="pg-card ${imgSelected ? "is-selected" : ""}">
          <div class="pg-card-top">
            <span>#${s.num} · ${esc(s.title)}</span>
            <span>Tocca per ingrandire${selCount ? ` · <span class="pg-badge-sel">${selCount} sel.</span>` : ""}</span>
          </div>
          <div class="pg-thumb-wrap" data-pg-zoom="${s.num}">
            <img class="pg-thumb" src="${esc(url)}" alt="${esc(s.title)}" loading="eager" data-pg-img="${s.num}">
          </div>
          <div class="pg-card-foot">
            <span>${esc(s.num)}.${esc(IMG_EXT)}</span>
            <a class="pg-link" href="${esc(url)}" target="_blank" rel="noopener">Apri originale</a>
          </div>
          ${partiteHtml}
          <div class="pg-actions">
            <button type="button" class="cg-btn ${imgSelected ? "cg-primary" : ""}" data-pg-sel-img="${s.num}">
              ${imgSelected ? "✓ Giocata selezionata" : "➕ Seleziona giocata intera"}
            </button>
            ${partite.length ? `<button type="button" class="cg-btn cg-primary" data-pg-add-img="${s.num}">🎟️ Aggiungi partite selezionate</button>` : ""}
          </div>
        </div>`;
    }).join("");

    const selCount = selected.size;

    root.innerHTML = `
      <div class="cg-card">
        <div class="pg-head">
          <div>
            <b>🐧 Immagini Settimanali Pengwin</b>
            <div class="pg-sub">Cartella <b>Pengwin/</b> · Carica fino a ${IMG_COUNT} immagini (<b>1.${IMG_EXT}</b> … <b>${IMG_COUNT}.${IMG_EXT}</b>) ogni settimana.</div>
            <div class="pg-sub">Metadati partite: <b>${esc(META_URL)}</b> ${metaLoaded ? "· caricati ✓" : "· non trovati (opzionali)"}</div>
          </div>
          <button type="button" class="cg-btn" data-pg-act="reload">🔄 Ricarica immagini</button>
        </div>
        <div class="pg-sub" style="margin-top:8px">
          ${allChecked ? `Immagini trovate: <b>${available.length} / ${IMG_COUNT}</b>` : "Controllo immagini in corso…"}
        </div>
      </div>
      <div class="pg-grid">${cardsHtml}</div>
      ${selCount ? `
        <div class="pg-selbar">
          <span class="pg-selcount">🎟️ ${selCount} voc${selCount === 1 ? "e" : "i"} selezionat${selCount === 1 ? "a" : "e"}</span>
          <span style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="cg-btn" data-pg-act="clear-sel">✕ Deseleziona tutto</button>
            <button type="button" class="cg-btn cg-primary" data-pg-act="add-sel">➕ Aggiungi alla Schedina</button>
          </span>
        </div>` : ""}
    `;

    // Gestione caricamento immagini
    root.querySelectorAll("img[data-pg-img]").forEach(img => {
      const num = Number(img.getAttribute("data-pg-img"));
      if (img.complete) {
        if (img.naturalWidth > 0) {
          if (loadedMap[num] !== true) { loadedMap[num] = true; draw(); }
        } else if (loadedMap[num] !== false) {
          loadedMap[num] = false;
          draw();
        }
      }
      img.addEventListener("load", () => {
        if (loadedMap[num] !== true) {
          loadedMap[num] = true;
          draw();
        }
      }, { once: true });
      img.addEventListener("error", () => {
        if (loadedMap[num] !== false) {
          loadedMap[num] = false;
          draw();
        }
      }, { once: true });
    });
  }

  function reloadImages() {
    ver = Date.now();
    loadedMap = {};
    metaMap = {};
    metaLoaded = false;
    // Non azzero `selected` per non perdere la selezione al ricarica
    draw();
    loadMeta().then(() => draw());
  }

  function onClick(ev) {
    // Pulsante ricarica
    const actBtn = ev.target.closest("[data-pg-act]");
    if (actBtn) {
      const act = actBtn.getAttribute("data-pg-act");
      if (act === "reload") { reloadImages(); return; }
      if (act === "clear-sel") { selected.clear(); draw(); return; }
      if (act === "add-sel") {
        const items = [];
        selected.forEach(k => {
          const m = k.match(/^img:(\d+)$/);
          if (m) { items.push(buildItemFromImage(Number(m[1]))); return; }
          const p = k.match(/^part:(\d+):(\d+)$/);
          if (p) {
            const num = Number(p[1]), idx = Number(p[2]);
            const meta = metaMap[num] || {};
            const partite = Array.isArray(meta.partite) ? meta.partite : [];
            if (partite[idx]) items.push(buildItemFromPartita(num, idx, partite[idx]));
          }
        });
        addToSchedina(items);
        return;
      }
    }

    // Checkbox partita
    const partEl = ev.target.closest("[data-pg-part]");
    if (partEl) {
      // Se il click è sulla label, lascia che il checkbox gestisca
      if (ev.target.tagName !== "INPUT") return;
      const key = partEl.getAttribute("data-pg-part");
      const [numS, idxS] = key.split(":");
      const num = Number(numS), idx = Number(idxS);
      const k = `part:${num}:${idx}`;
      if (ev.target.checked) selected.add(k); else selected.delete(k);
      // aggiorna solo la card senza ridisegnare tutto
      partEl.classList.toggle("is-selected", ev.target.checked);
      updateSelBar();
      return;
    }

    // Seleziona giocata intera
    const selImg = ev.target.closest("[data-pg-sel-img]");
    if (selImg) {
      const num = Number(selImg.getAttribute("data-pg-sel-img"));
      const k = `img:${num}`;
      if (selected.has(k)) selected.delete(k); else selected.add(k);
      draw();
      return;
    }

    // Aggiungi partite selezionate di una singola immagine
    const addImg = ev.target.closest("[data-pg-add-img]");
    if (addImg) {
      const num = Number(addImg.getAttribute("data-pg-add-img"));
      const meta = metaMap[num] || {};
      const partite = Array.isArray(meta.partite) ? meta.partite : [];
      const items = [];
      partite.forEach((p, i) => {
        if (selected.has(`part:${num}:${i}`)) items.push(buildItemFromPartita(num, i, p));
      });
      if (!items.length) { alert("Seleziona almeno una partita di questa giocata."); return; }
      addToSchedina(items);
      return;
    }

    // Zoom immagine
    const zoomEl = ev.target.closest("[data-pg-zoom]");
    if (zoomEl) {
      const num = Number(zoomEl.getAttribute("data-pg-zoom"));
      const slot = SLOTS.find(s => s.num === num);
      if (slot && loadedMap[num] === true) {
        openLightbox(`${slot.src}?t=${ver}`, `#${slot.num} · ${slot.title}`);
      }
    }
  }

  function updateSelBar() {
    if (!root) return;
    const bar = root.querySelector(".pg-selbar");
    const n = selected.size;
    if (!n) { if (bar) bar.remove(); return; }
    if (bar) {
      const c = bar.querySelector(".pg-selcount");
      if (c) c.textContent = `🎟️ ${n} voc${n === 1 ? "e" : "i"} selezionat${n === 1 ? "a" : "e"}`;
    } else {
      draw();
    }
  }

  window.CGPengwin = {
    render(container) {
      if (root !== container) {
        root = container;
        root.addEventListener("click", onClick);
      }
      reloadImages();
    },
    getSummary() {
      const found = SLOTS.filter(s => loadedMap[s.num] === true).length;
      const sel = selected.size;
      if (sel) return `${found}/${IMG_COUNT} img · ${sel} sel.`;
      if (found > 0) return `${found}/${IMG_COUNT} immagini`;
      return `Cartella Pengwin/ (${IMG_COUNT} slot)`;
    },
    /** API pubblica per aggiungere programmaticamente una partita Pengwin alla Schedina */
    addToSchedina,
    getSelected() { return Array.from(selected); }
  };

  reloadImages();
})();