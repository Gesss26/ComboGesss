/* ComboGesss — Conto: schedine giocate, depositi, prelievi, lista e grafico */
(function () {
  "use strict";

  const KEY = "combogesss_conto", SKEY = "combogesss_settings";
  const MON = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
  const COL = { won: "#34d399", lost: "#f87171", open: "#fbbf24", cash: "#a78bfa", deposito: "#22d3ee", prelievo: "#fb923c" };
  const UI = { type: "schedina", filter: "all", period: "all", mode: "saldo" };
  let root = null;

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const r2 = n => Math.round(n * 100) / 100;
  const num = v => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function cur() { try { return (JSON.parse(localStorage.getItem(SKEY) || "{}") || {}).currency || "€"; } catch (_) { return "€"; } }
  function fmt(n, signed) {
    const s = Math.abs(n).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? "−" : (signed && n > 0 ? "+" : "")) + s + " " + cur();
  }
  function load() { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
  function storeRaw(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (_) {} }
  function store(a) { storeRaw(a); schedulePush(); }

  /* ---------- Calcoli ---------- */
  function autoSettle(a) {
    if (!window.CGSchedina || !window.CGSchedina.settle) return false;
    let ch = false;
    for (const e of a) {
      if (e.type !== "schedina" || e.result !== "open" || !e.legs || !e.legs.length) continue;
      const s = window.CGSchedina.settle(e.legs);
      if (s === "won") { e.result = "won"; e.payout = winOf(e) || 0; e.cash = e.payout < e.amount; e.auto = true; ch = true; }
      else if (s === "lost") { e.result = "lost"; e.payout = 0; e.auto = true; ch = true; }
    }
    return ch;
  }
  const winOf = e => e.win > 0 ? r2(e.win) : (e.odd > 0 ? r2(e.amount * e.odd) : null); // totale vincita (incasso se la schedina viene presa)
  const isCash = e => e.type === "schedina" && e.result === "won" && (!!e.cash || e.payout < e.amount); // incassata con cashout (anche sotto la puntata)
  const oddOf = (win, amount) => win > amount ? r2(win / amount) : null;
  const sortKey = e => e.y * 10000 + e.m * 100 + e.d;
  function computed(a) {
    const s = a.slice().sort((p, q) => sortKey(p) - sortKey(q) || p.t - q.t);
    let bal = 0, pl = 0;
    return s.map(e => {
      let eff = 0;
      if (e.type === "deposito") eff = e.amount;
      else if (e.type === "prelievo") eff = -e.amount;
      else {
        eff = -e.amount + (e.result === "won" ? e.payout : 0);
        if (e.result === "won") pl += e.payout - e.amount; else if (e.result === "lost") pl -= e.amount;
      }
      bal += eff;
      return { e, eff, bal: r2(bal), plCum: r2(pl) };
    });
  }
  function summaryOf(a) {
    const rows = computed(a);
    const S = { balance: rows.length ? rows[rows.length - 1].bal : 0, pl: 0, staked: 0, openStake: 0, dep: 0, wd: 0, won: 0, cash: 0, lost: 0, open: 0, closedStake: 0 };
    for (const { e } of rows) {
      if (e.type === "deposito") S.dep += e.amount;
      else if (e.type === "prelievo") S.wd += e.amount;
      else {
        S.staked += e.amount;
        if (e.result === "won") { if (isCash(e)) S.cash++; else S.won++; S.pl += e.payout - e.amount; S.closedStake += e.amount; }
        else if (e.result === "lost") { S.lost++; S.pl -= e.amount; S.closedStake += e.amount; }
        else { S.open++; S.openStake += e.amount; }
      }
    }
    S.pl = r2(S.pl);
    S.hit = (S.won + S.lost) ? S.won / (S.won + S.lost) * 100 : null;
    S.roi = S.closedStake ? S.pl / S.closedStake * 100 : null;
    return S;
  }
  function getSummary() {
    const a = load();
    if (autoSettle(a)) store(a);
    return summaryOf(a);
  }

  /* ---------- Rendering ---------- */
  function typeLabel(e) {
    if (e.type === "deposito") return "Deposito";
    if (e.type === "prelievo") return "Prelievo";
    return "Schedina " + (isCash(e) ? "cashout" : e.result === "won" ? "presa" : e.result === "lost" ? "persa" : "in corso");
  }
  function colorOf(e) { return e.type === "schedina" ? (isCash(e) ? COL.cash : COL[e.result]) : COL[e.type]; }

  function kpiHtml(S) {
    const k = (l, v, cls) => `<div class="ct-kpi"><div class="ct-kl">${l}</div><div class="ct-kv ${cls || ""}">${v}</div></div>`;
    return `
      ${k("Saldo disponibile", fmt(S.balance), S.balance >= 0 ? "ct-big" : "ct-big ct-neg")}
      ${k("Utile / Perdita", fmt(S.pl, true), S.pl > 0 ? "ct-pos" : S.pl < 0 ? "ct-neg" : "")}
      ${k("Investito (schedine)", fmt(S.staked))}
      ${k("In gioco", fmt(S.openStake), "ct-amber")}
      ${k("Prese / Perse", `<span class="ct-pos">${S.won}</span> / <span class="ct-neg">${S.lost}</span>` + (S.cash ? ` <span class="ct-dim ct-s">(+${S.cash} cashout)</span>` : "") + (S.open ? ` <span class="ct-dim ct-s">(+${S.open} in corso)</span>` : ""))}
      ${k("Hit rate", S.hit === null ? "—" : S.hit.toFixed(0) + "%")}
      ${k("ROI", S.roi === null ? "—" : (S.roi >= 0 ? "+" : "") + S.roi.toFixed(1) + "%", S.roi > 0 ? "ct-pos" : S.roi < 0 ? "ct-neg" : "")}
      ${k("Depositi / Prelievi", `<span class="ct-cy">${fmt(S.dep)}</span> / <span class="ct-or">${fmt(S.wd)}</span>`)}`;
  }

  function filteredRows() {
    let rows = computed(load());
    const now = new Date(), ty = now.getFullYear(), tm = now.getMonth() + 1;
    if (UI.period === "month") rows = rows.filter(r => r.e.y === ty && r.e.m === tm);
    else if (UI.period === "30d") {
      const lim = Date.now() - 30 * 864e5;
      rows = rows.filter(r => new Date(r.e.y, r.e.m - 1, r.e.d).getTime() >= lim);
    }
    return rows;
  }

  function chartHtml(rows) {
    const pts = UI.mode === "saldo"
      ? rows.map(r => ({ r, v: r.bal }))
      : rows.filter(r => r.e.type === "schedina" && r.e.result !== "open").map(r => ({ r, v: r.plCum }));
    if (!pts.length) return `<div class="ct-empty">Nessun dato da mostrare${UI.mode === "pl" ? " (servono schedine chiuse)" : ""}.</div>`;
    const W = 700, H = 250, pl = 58, pr = 14, pt = 14, pb = 28;
    const vals = pts.map(p => p.v);
    let min = Math.min(0, ...vals), max = Math.max(0, ...vals);
    if (min === max) max = min + 1;
    const pad8 = (max - min) * 0.08;
    const lo = min - pad8, hi = max + pad8;
    const X = i => pl + (pts.length === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (pts.length - 1));
    const Y = v => pt + (hi - v) / (hi - lo) * (H - pt - pb);
    const line = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
    const area = `${line} L${X(pts.length - 1).toFixed(1)},${Y(0).toFixed(1)} L${X(0).toFixed(1)},${Y(0).toFixed(1)} Z`;
    const ticks = [...new Set([min, 0, max].map(v => +v.toFixed(2)))];
    const grid = ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(134,179,216,${v === 0 ? .55 : .2})" ${v === 0 ? 'stroke-dasharray="4 4"' : ""}/>
      <text x="${pl - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#86b3d8">${Math.round(v)}</text>`).join("");
    const nx = Math.min(5, pts.length);
    const xl = Array.from({ length: nx }, (_, k) => {
      const i = nx === 1 ? 0 : Math.round(k * (pts.length - 1) / (nx - 1));
      const e = pts[i].r.e;
      return `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#86b3d8">${pad(e.d)}/${pad(e.m)}</text>`;
    }).join("");
    const dots = pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="5" fill="${colorOf(p.r.e)}" stroke="#020817" stroke-width="1.5" data-ct="pt" data-i="${i}" style="cursor:pointer"><title>${esc(pad(p.r.e.d) + "/" + pad(p.r.e.m) + " · " + typeLabel(p.r.e) + " · " + fmt(p.v))}</title></circle>`).join("");
    window.__ctPts = pts;
    return `
      <svg viewBox="0 0 ${W} ${H}" class="ct-svg" role="img" aria-label="Andamento del conto">
        <defs><linearGradient id="ctg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee" stop-opacity=".35"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></linearGradient></defs>
        ${grid}<path d="${area}" fill="url(#ctg)"/><path d="${line}" fill="none" stroke="#67e8f9" stroke-width="2.2" stroke-linejoin="round"/>${dots}${xl}
      </svg>
      <div id="ct-cap" class="ct-dim ct-s">Tocca un punto per i dettagli</div>
      <div class="ct-legend"><i style="background:${COL.won}"></i>Presa <i style="background:${COL.lost}"></i>Persa <i style="background:${COL.cash}"></i>Cashout <i style="background:${COL.open}"></i>In corso <i style="background:${COL.deposito}"></i>Deposito <i style="background:${COL.prelievo}"></i>Prelievo</div>`;
  }

  function rowHtml(r) {
    const e = r.e, c = colorOf(e);
    const yr = e.y !== new Date().getFullYear() ? "/" + e.y : "";
    let chip, main, sub = "";
    if (e.type === "deposito") { chip = `<span class="ct-chip" style="--c:${c}">DEPOSITO</span>`; main = `<span style="color:${c}">${fmt(e.amount, true)}</span>`; }
    else if (e.type === "prelievo") { chip = `<span class="ct-chip" style="--c:${c}">PRELIEVO</span>`; main = `<span style="color:${c}">${fmt(-e.amount)}</span>`; }
    else {
      chip = `<span class="ct-chip" style="--c:${c}">${isCash(e) ? "CASHOUT" : e.result === "won" ? "PRESA" : e.result === "lost" ? "PERSA" : "IN CORSO"}</span>`;
      const prof = e.result === "won" ? e.payout - e.amount : e.result === "lost" ? -e.amount : null;
      const mc = isCash(e) ? (prof >= 0 ? COL.won : COL.lost) : c;
      main = prof === null ? `<span style="color:${c}">${fmt(e.amount)}</span>` : `<span style="color:${mc}">${fmt(prof, true)}</span>`;
      const wv = winOf(e);
      sub = isCash(e)
        ? `puntata ${fmt(e.amount)} → cashout ${fmt(e.payout)}${wv && wv !== e.payout ? " (vincita possibile " + fmt(wv) + ")" : ""}`
        : `puntata ${fmt(e.amount)}${wv ? " · totale vincita " + fmt(wv) : ""}${e.result === "won" && e.payout !== wv ? " → incasso " + fmt(e.payout) : ""}${e.auto ? " · esito automatico" : ""}`;
    }
    const legs = (e.legs && e.legs.length) ? `<details class="ct-det"><summary>${e.legs.length} eventi</summary>${e.legs.map(l => `<div>${esc(l.home)} - ${esc(l.away)}: <b>${esc(l.label)}</b> @${Number(l.odd).toFixed(2)}</div>`).join("")}</details>` : "";
    const acts = e.type === "schedina"
      ? (e.result === "open"
        ? `<button class="ct-ab" data-ct="won" data-id="${e.id}" style="--c:${COL.won}">✅ Presa</button><button class="ct-ab" data-ct="cash" data-id="${e.id}" style="--c:${COL.cash}">💸 Cashout</button><button class="ct-ab" data-ct="lost" data-id="${e.id}" style="--c:${COL.lost}">❌ Persa</button>`
        : `<button class="ct-ab" data-ct="reopen" data-id="${e.id}" style="--c:#86b3d8">↩ Riapri</button>`)
      : "";
    return `
      <div class="ct-row" style="--c:${c}">
        <div class="ct-date">${pad(e.d)}/${pad(e.m)}<span class="ct-dim ct-s">${yr}</span></div>
        <div class="ct-mid">${chip}${e.note ? ` <span class="ct-note">${esc(e.note)}</span>` : ""}
          <div class="ct-dim ct-s">${esc(sub)}</div>${legs}</div>
        <div class="ct-amt">${main}<div class="ct-dim ct-s">saldo ${fmt(r.bal)}</div></div>
        <div class="ct-act">${acts}<button class="ct-ab" data-ct="del" data-id="${e.id}" title="Elimina">🗑️</button></div>
      </div>`;
  }

  function renderKpi() { const k = $("#ct-kpi", root); if (k) k.innerHTML = kpiHtml(summaryOf(load())); }

  function renderDyn() {
    const rows = filteredRows();
    let list = rows.slice().reverse();
    if (UI.filter === "sch") list = list.filter(r => r.e.type === "schedina");
    else if (UI.filter === "mov") list = list.filter(r => r.e.type !== "schedina");
    $("#ct-dyn", root).innerHTML = `
      <div class="cg-card">
        <div class="ct-head"><h3>📈 Andamento</h3>
          <div class="ct-seg">
            <button class="${UI.mode === "saldo" ? "on" : ""}" data-ct="mode" data-v="saldo">Saldo</button>
            <button class="${UI.mode === "pl" ? "on" : ""}" data-ct="mode" data-v="pl">Utile cumulato</button>
          </div>
          <select id="ct-period" class="ct-sel">
            <option value="all" ${UI.period === "all" ? "selected" : ""}>Tutto</option>
            <option value="month" ${UI.period === "month" ? "selected" : ""}>Questo mese</option>
            <option value="30d" ${UI.period === "30d" ? "selected" : ""}>Ultimi 30 giorni</option>
          </select>
        </div>
        ${chartHtml(rows)}
      </div>
      <div class="cg-card">
        <div class="ct-head"><h3>📋 Lista (${list.length})</h3>
          <div class="ct-seg">
            ${[["all", "Tutti"], ["sch", "Schedine"], ["mov", "Depositi/Prelievi"]].map(([v, l]) => `<button class="${UI.filter === v ? "on" : ""}" data-ct="filter" data-v="${v}">${l}</button>`).join("")}
          </div>
          <button class="cg-btn ct-mini" data-ct="export">⬇️ Excel</button>
        </div>
        ${list.length ? list.map(rowHtml).join("") : `<div class="ct-empty">Nessuna voce. Aggiungi la tua prima operazione qui sopra.</div>`}
      </div>`;
  }

  function formHtml() {
    const t = new Date();
    return `
      <div class="cg-card">
        <h3>➕ Nuova operazione</h3>
        <div class="ct-form" id="ct-form" data-type="${UI.type}" data-res="open">
          <div class="ct-seg" style="margin-bottom:10px">
            ${[["schedina", "🎟️ Schedina"], ["deposito", "⬇️ Deposito"], ["prelievo", "⬆️ Prelievo"]].map(([v, l]) => `<button class="${UI.type === v ? "on" : ""}" data-ct="type" data-v="${v}">${l}</button>`).join("")}
          </div>
          <div class="ct-fields">
            <label>Giorno<input id="ct-d" type="number" min="1" max="31" value="${t.getDate()}" inputmode="numeric"></label>
            <label>Mese<select id="ct-m">${MON.map((m, i) => `<option value="${i + 1}" ${i === t.getMonth() ? "selected" : ""}>${m}</option>`).join("")}</select></label>
            <label>Anno<input id="ct-y" type="number" value="${t.getFullYear()}" inputmode="numeric"></label>
            <label><span class="ct-l-sch">Euro investiti</span><span class="ct-l-mov">Importo</span><input id="ct-a" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0,00"></label>
            <label class="ct-sch"><span id="ct-wl">Totale vincita</span><input id="ct-w" type="number" step="0.01" min="0" inputmode="decimal" placeholder="es. 35,00"></label>
            <label class="ct-sch">Esito<select id="ct-r"><option value="open">⏳ In corso</option><option value="won">✅ Presa</option><option value="cash">💸 Cashout</option><option value="lost">❌ Persa</option></select></label>
            <label class="ct-wide">Nota (opzionale)<input id="ct-n" type="text" maxlength="80" placeholder="es. multipla sabato"></label>
          </div>
          <div id="ct-err" class="ct-err"></div>
          <button class="cg-btn cg-primary" style="width:100%" data-ct="add">➕ Aggiungi alla lista</button>
        </div>
      </div>`;
  }

  /* ---------- Azioni ---------- */
  function err(msg) { const e = $("#ct-err", root); if (e) e.textContent = msg || ""; }
  function refresh() { renderKpi(); renderDyn(); }

  function addEntry() {
    const f = $("#ct-form", root), type = f.dataset.type;
    const d = +$("#ct-d").value, m = +$("#ct-m").value, y = +$("#ct-y").value;
    const dt = new Date(y, m - 1, d);
    if (!(y >= 2000 && y <= 2100) || dt.getMonth() !== m - 1 || dt.getDate() !== d) return err("Data non valida.");
    const amount = num($("#ct-a").value);
    if (!(amount > 0)) return err("Inserisci un importo maggiore di zero.");
    const e = { id: uid(), t: Date.now(), type, d, m, y, amount: r2(amount), note: $("#ct-n").value.trim() };
    if (type === "schedina") {
      const w = num($("#ct-w").value), res = $("#ct-r").value;
      if (res === "cash") {
        if (!(w > 0)) return err("Per un cashout inserisci quanto hai incassato.");
        e.win = r2(w); e.odd = oddOf(e.win, e.amount);
        e.result = "won"; e.cash = true; e.payout = e.win;
      } else {
        if (res !== "won" && $("#ct-w").value && !(w > amount)) return err("Il totale vincita deve essere maggiore dell'importo investito.");
        e.win = Number.isFinite(w) && w > 0 ? r2(w) : null;
        e.odd = oddOf(e.win, e.amount);
        e.result = res; e.payout = 0;
        if (res === "won") {
          if (!(e.win > 0)) return err("Per una schedina presa inserisci il totale vincita.");
          e.payout = e.win;
          if (e.payout < e.amount) e.cash = true; // incasso sotto la puntata = cashout
        }
      }
    }
    const a = load(); a.push(e); store(a);
    err("");
    ["#ct-a", "#ct-w", "#ct-n"].forEach(s => { $(s).value = ""; });
    $("#ct-r").value = "open"; f.dataset.res = "open"; setWLabel("open");
    refresh();
  }

  function setWLabel(v) { const l = document.getElementById("ct-wl"); if (l) l.textContent = v === "cash" ? "Incasso cashout" : "Totale vincita"; }

  function setCash(id) {
    const a = load(), e = a.find(x => x.id === id);
    if (!e) return;
    const p = num(prompt("Quanto hai incassato con il cashout? (anche meno della puntata di " + fmt(e.amount) + ")", ""));
    if (!(p > 0)) return;
    e.result = "won"; e.cash = true; e.payout = r2(p); e.auto = false;
    store(a); refresh();
  }

  function setResult(id, res) {
    const a = load(), e = a.find(x => x.id === id);
    if (!e) return;
    if (res === "won") {
      let p = winOf(e) || NaN;
      if (!(p > 0)) {
        p = num(prompt("Qual è il totale vincita (quanto hai incassato in tutto)?", ""));
        if (!(p > 0)) return;
        e.win = r2(p); e.odd = oddOf(e.win, e.amount);
      }
      e.payout = r2(p);
      e.cash = e.payout < e.amount;
    } else { e.payout = 0; e.cash = false; }
    e.result = res; e.auto = false;
    store(a); refresh();
  }

  function download(name, blob) {
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1500);
  }
  function exportData() {
    if (window.XLSX) { XLSX.writeFile(buildWorkbook(), "combogesss-conto.xlsx"); return; }
    const data = computed(load()).map(({ e, eff, bal }) => ({
      Data: `${pad(e.d)}/${pad(e.m)}/${e.y}`, Tipo: typeLabel(e), Importo: e.amount, "Totale vincita": winOf(e) || "",
      Vincita: e.result === "won" ? e.payout : "", Effetto: eff, Saldo: bal, Nota: e.note || ""
    }));
    const head = Object.keys(data[0] || { Data: 1 });
    const csv = [head.join(";")].concat(data.map(r => head.map(h => String(r[h]).replace(/;/g, ",")).join(";"))).join("\n");
    download("combogesss-conto.csv", new Blob([csv], { type: "text/csv" }));
  }

  function onClick(ev) {
    const t = ev.target.closest("[data-ct]");
    if (!t) return;
    const a = t.dataset.ct;
    if (a === "type") {
      UI.type = t.dataset.v; $("#ct-form", root).dataset.type = UI.type;
      t.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === t));
      err("");
    }
    else if (a === "add") addEntry();
    else if (a === "won" || a === "lost") setResult(t.dataset.id, a);
    else if (a === "reopen") setResult(t.dataset.id, "open");
    else if (a === "cash") setCash(t.dataset.id);
    else if (a === "del") { if (confirm("Eliminare questa voce?")) { store(load().filter(x => x.id !== t.dataset.id)); refresh(); } }
    else if (a === "mode") { UI.mode = t.dataset.v; renderDyn(); }
    else if (a === "filter") { UI.filter = t.dataset.v; renderDyn(); }
    else if (a === "export") exportData();
    else if (a === "sync") sync(true);
    else if (a === "reset-excel") resetExcel();
    else if (a === "sync-save") {
      const repo = ($("#ct-gh-repo", root).value || "").trim(), path = ($("#ct-gh-path", root).value || "").trim().replace(/^\/+/, ""), br = ($("#ct-gh-branch", root).value || "").trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !path) { status("err", "Scrivi il repository come utente/repo e il percorso del file."); return; }
      lsSet(CFG_KEY, JSON.stringify({ repo, path, branch: br })); lsDel(META_KEY);
      sync(true);
    }
    else if (a === "pt") {
      const p = (window.__ctPts || [])[+t.dataset.i], cap = $("#ct-cap", root);
      if (p && cap) cap.textContent = `${pad(p.r.e.d)}/${pad(p.r.e.m)} · ${typeLabel(p.r.e)} · ${fmt(p.r.eff, true)} · ${UI.mode === "saldo" ? "saldo" : "utile cumulato"} ${fmt(p.v)}`;
    }
  }

  function onChange(ev) {
    const id = ev.target.id;
    if (id === "ct-period") { UI.period = ev.target.value; renderDyn(); }
    else if (id === "ct-r") { $("#ct-form", root).dataset.res = ev.target.value; setWLabel(ev.target.value); }
  }

  function render(container) {
    root = container;
    const a = load();
    if (autoSettle(a)) store(a);
    root.innerHTML = `<div id="ct-kpi" class="ct-kpis"></div>${syncBarHtml()}${formHtml()}<div id="ct-dyn"></div>`;
    renderKpi(); renderDyn();
    if (!SY.busy) sync(false);
    if (!root.dataset.bound) {
      root.dataset.bound = "1";
      root.addEventListener("click", onClick);
      root.addEventListener("change", onChange);
    }
  }

  function addFromSchedina(c, btn) {
    const v = prompt(`Quanti ${cur()} punti su questa schedina (@${Number(c.odd).toFixed(2)})?`, "10");
    if (v === null) return;
    const amt = num(v);
    if (!(amt > 0)) { alert("Importo non valido."); return; }
    const t = new Date(), a = load();
    a.push({
      id: uid(), t: Date.now(), type: "schedina", d: t.getDate(), m: t.getMonth() + 1, y: t.getFullYear(),
      amount: r2(amt), odd: r2(c.odd), win: r2(amt * c.odd), result: "open", payout: 0, note: "da generatore",
      legs: c.legs.map(l => ({ code: l.code, home: l.home, away: l.away, date: l.date, time: l.time, label: l.label, pct: l.pct, odd: l.odd, oddType: l.oddType }))
    });
    store(a);
    if (btn) btn.textContent = "Aggiunta al Conto ✓";
  }

  /* ---------- Excel su GitHub: salvataggio e lettura ---------- */
  const GH_TOKEN_KEY = "combogesss_gh_token", GH_BRANCH_KEY = "combogesss_gh_branch"; // token e branch sono gestiti da Impostazioni
  const CFG_KEY = "combogesss_conto_sync_cfg", META_KEY = "combogesss_conto_sync_meta"; // volutamente fuori dai backup
  const DEF_CFG = { repo: "Gesss26/ComboGesss", path: "data/conto.xlsx" };
  const TIPO = { schedina: "Schedina", deposito: "Deposito", prelievo: "Prelievo" };
  const ESITO = { open: "In corso", won: "Presa", lost: "Persa", cash: "Cashout" };
  const HEAD = ["ID", "Data", "Tipo", "Importo", "Totale vincita", "Esito", "Incasso (Cashout o se diverso)", "Nota", "Eventi", "Effetto (calcolato)", "Saldo (calcolato)", "Creato (non modificare)", "Eventi JSON (non modificare)", "Auto"];
  const ICON = { ok: "✅", busy: "⏳", pending: "⏳", warn: "⚠️", err: "❌", off: "☁️" };
  const SY = { busy: false, again: false, timer: null, kind: "off", msg: "", last: 0, retries: 0 };

  const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (_) {} };
  function cfg() {
    let c = {}; try { c = JSON.parse(lsGet(CFG_KEY) || "{}") || {}; } catch (_) {}
    return {
      repo: String(c.repo || DEF_CFG.repo).trim(),
      path: String(c.path || DEF_CFG.path).trim().replace(/^\/+/, ""),
      branch: String(c.branch || lsGet(GH_BRANCH_KEY) || "main").trim() || "main"
    };
  }
  const token = () => String(lsGet(GH_TOKEN_KEY) || "").trim();
  function meta() { try { return JSON.parse(lsGet(META_KEY) || "null"); } catch (_) { return null; } }
  const setMeta = m => lsSet(META_KEY, JSON.stringify(m));

  function status(kind, msg) { SY.kind = kind; SY.msg = msg; paintStatus(); }
  function paintStatus() {
    const e = document.getElementById("ct-sync-msg");
    if (e) { e.textContent = (ICON[SY.kind] || "") + " " + SY.msg; e.dataset.k = SY.kind; }
  }
  function okMsg() { const d = new Date(); return "Sincronizzato con GitHub alle " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }

  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h + ":" + s.length; }
  // forma "canonica" dei dati: serve a capire se qualcosa è davvero cambiato (locale o su GitHub)
  function canon(a) {
    return JSON.stringify(a.map(e => ({
      id: String(e.id), t: e.t, type: e.type, d: e.d, m: e.m, y: e.y, amount: e.amount, win: e.type === "schedina" ? winOf(e) : null,
      result: e.type === "schedina" ? e.result : null, cash: isCash(e),
      payout: e.type === "schedina" && e.result === "won" ? e.payout : 0,
      note: e.note || "", auto: !!e.auto, legs: (e.legs && e.legs.length) ? e.legs : null
    })).sort((p, q) => p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  }

  function b64FromBytes(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function bytesFromB64(b) { const s = atob(String(b).replace(/\s/g, "")), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

  /* --- Costruzione del file Excel --- */
  function buildWorkbook() {
    const rows = computed(load());
    const ws = {};
    const put = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
    HEAD.forEach((h, c) => put(0, c, { t: "s", v: h }));
    rows.forEach(({ e, eff, bal }, i) => {
      const r = i + 1, R = r + 1;
      put(r, 0, { t: "s", v: String(e.id) });
      put(r, 1, { t: "n", v: (Date.UTC(e.y, e.m - 1, e.d) - Date.UTC(1899, 11, 30)) / 864e5, z: "dd/mm/yyyy" });
      put(r, 2, { t: "s", v: TIPO[e.type] || "Schedina" });
      put(r, 3, { t: "n", v: e.amount, z: "0.00" });
      const wv = e.type === "schedina" ? winOf(e) : null;
      if (wv) put(r, 4, { t: "n", v: wv, z: "0.00" });
      if (e.type === "schedina") put(r, 5, { t: "s", v: ESITO[isCash(e) ? "cash" : e.result] || "In corso" });
      if (e.type === "schedina" && e.result === "won" && (isCash(e) || e.payout !== wv)) put(r, 6, { t: "n", v: e.payout, z: "0.00" });
      if (e.note) put(r, 7, { t: "s", v: e.note });
      if (e.legs && e.legs.length) {
        put(r, 8, { t: "s", v: e.legs.map(l => `${l.home} - ${l.away}: ${l.label} @${Number(l.odd).toFixed(2)}`).join(" | ") });
        put(r, 12, { t: "s", v: JSON.stringify(e.legs) });
      }
      put(r, 9, { t: "n", v: eff, z: "0.00", f: `IF(C${R}="Deposito",D${R},IF(C${R}="Prelievo",-D${R},-D${R}+IF(OR(F${R}="Presa",F${R}="Cashout"),IF(G${R}="",E${R},G${R}),0)))` });
      put(r, 10, { t: "n", v: bal, z: "0.00", f: `SUM(J$2:J${R})` });
      put(r, 11, { t: "n", v: e.t });
      if (e.auto) put(r, 13, { t: "s", v: "sì" });
    });
    ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length, 1), c: HEAD.length - 1 } });
    ws["!cols"] = [14, 12, 11, 10, 8, 10, 10, 26, 44, 16, 16, 16, 16, 7].map(w => ({ wch: w }));
    ws["!freeze"] = { xSplit: 0, ySplit: 1 };
    const help = XLSX.utils.aoa_to_sheet([
      ["ComboGesss — come modificare questo file a mano"],
      [""],
      ["Una riga = un'operazione. Puoi aggiungere, cambiare o cancellare righe nel foglio «Conto»."],
      ["Data: gg/mm/aaaa."],
      ["Tipo: Schedina, Deposito oppure Prelievo."],
      ["Importo: euro puntati (Schedina) o importo del movimento (Deposito/Prelievo)."],
      ["Totale vincita: quanto incassi in tutto se la schedina viene presa (solo Schedina). Se imposti l'esito su Presa, il Conto incassa questo totale."],
      ["Esito (solo Schedina): In corso, Presa, Cashout oppure Persa."],
      ["Cashout: metti Esito = Cashout e scrivi in «Incasso» quanto hai incassato (anche meno dell'Importo: l'Effetto sarà negativo)."],
      ["Incasso: per le altre schedine lascialo vuoto; compilalo solo se hai incassato una cifra diversa dal Totale vincita."],
      ["ID: lascialo vuoto sulle righe nuove, lo assegna l'app."],
      ["Le colonne «calcolato», «Eventi» e quelle «non modificare» non vanno toccate: l'app le ricalcola."],
      ["Se una riga ha un errore (data, tipo, importo...) l'app non sovrascrive il file e ti dice quale riga correggere."]
    ]);
    help["!cols"] = [{ wch: 110 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Conto");
    XLSX.utils.book_append_sheet(wb, help, "Istruzioni");
    return wb;
  }
  const buildBytes = () => new Uint8Array(XLSX.write(buildWorkbook(), { type: "array", bookType: "xlsx" }));

  /* --- Lettura del file Excel (tollera modifiche manuali) --- */
  function parseDateCell(v) {
    if (typeof v === "number" && v > 20000) { const o = XLSX.SSF.parse_date_code(v); if (o) return { y: o.y, m: o.m, d: o.d }; }
    const s = String(v).trim();
    let m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
    if (m) { let y = +m[3]; if (y < 100) y += 2000; return { d: +m[1], m: +m[2], y }; }
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return { y: +m[1], m: +m[2], d: +m[3] };
    return null;
  }
  function parseWorkbook(bytes) {
    const out = { entries: [], errors: [], generated: 0 };
    let wb;
    try { wb = XLSX.read(bytes, { type: "array" }); } catch (e) { out.errors.push("il file non è un Excel valido"); return out; }
    const ws = wb.Sheets["Conto"] || wb.Sheets[wb.SheetNames[0]];
    if (!ws) { out.errors.push("foglio «Conto» non trovato"); return out; }
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true, blankrows: true });
    const hdr = (aoa[0] || []).map(h => String(h).trim().toLowerCase());
    const ix = n => hdr.indexOf(n.toLowerCase());
    const C = { id: ix("ID"), data: ix("Data"), tipo: ix("Tipo"), imp: ix("Importo"), win: ix("Totale vincita"), quota: ix("Quota"), esito: ix("Esito"), vin: [ix("Incasso (Cashout o se diverso)"), ix("Incasso (solo se diverso)"), ix("Incasso"), ix("Vincita")].find(x => x >= 0) ?? -1, nota: ix("Nota"), t: ix("Creato (non modificare)"), legs: ix("Eventi JSON (non modificare)"), auto: ix("Auto") };
    if (C.data < 0 || C.tipo < 0 || C.imp < 0) { out.errors.push("mancano le colonne Data / Tipo / Importo nella prima riga"); return out; }
    const seen = new Set();
    const now = Date.now();
    for (let i = 1; i < aoa.length; i++) {
      const row = aoa[i], g = k => (k >= 0 && row[k] !== undefined) ? row[k] : "";
      const R = "riga " + (i + 1);
      if (String(g(C.data)).trim() === "" && String(g(C.tipo)).trim() === "" && String(g(C.imp)).trim() === "") continue; // riga vuota o solo formule
      const dt = parseDateCell(g(C.data));
      if (!dt || !(dt.y >= 2000 && dt.y <= 2100)) { out.errors.push(R + ": data non valida"); continue; }
      const chk = new Date(dt.y, dt.m - 1, dt.d);
      if (chk.getMonth() !== dt.m - 1 || chk.getDate() !== dt.d) { out.errors.push(R + ": data non valida"); continue; }
      const ts = String(g(C.tipo)).trim().toLowerCase();
      const type = ts.startsWith("dep") ? "deposito" : ts.startsWith("prel") ? "prelievo" : ts.startsWith("sched") ? "schedina" : null;
      if (!type) { out.errors.push(R + ": Tipo non riconosciuto (usa Schedina, Deposito o Prelievo)"); continue; }
      const amount = num(g(C.imp));
      if (!(amount > 0)) { out.errors.push(R + ": importo non valido"); continue; }
      let id = String(g(C.id)).trim();
      if (!id || seen.has(id)) { id = uid(); out.generated++; }
      seen.add(id);
      let t = num(g(C.t));
      if (!(t > 0)) t = now + i;
      const e = { id, t, type, d: dt.d, m: dt.m, y: dt.y, amount: r2(amount), note: String(g(C.nota)).trim() };
      if (type === "schedina") {
        let win = C.win >= 0 ? num(g(C.win)) : NaN;
        if (!(win > 0) && C.quota >= 0) { const q = num(g(C.quota)); if (q >= 1.01) win = e.amount * q; } // vecchio formato con la Quota
        const rs = String(g(C.esito)).trim().toLowerCase();
        let explicitCash = false;
        if (!rs || rs.startsWith("in c") || rs.startsWith("aper") || rs === "open") e.result = "open";
        else if (rs.startsWith("cash")) { e.result = "won"; explicitCash = true; }
        else if (rs.startsWith("pres") || rs.startsWith("vint") || rs.startsWith("vinc") || rs === "won") e.result = "won";
        else if (rs.startsWith("pers") || rs === "lost") e.result = "lost";
        else { out.errors.push(R + ": Esito non riconosciuto (usa In corso, Presa, Cashout o Persa)"); continue; }
        if (e.result !== "won" && win > 0 && !(win > e.amount)) { out.errors.push(R + ": il Totale vincita deve essere maggiore dell'Importo"); continue; }
        e.win = win > 0 ? r2(win) : null;
        e.odd = oddOf(e.win, e.amount);
        e.payout = 0;
        if (e.result === "won") {
          let p = num(g(C.vin));
          if (explicitCash && !(p > 0)) { out.errors.push(R + ": Cashout senza Incasso"); continue; }
          if (!(p > 0)) p = e.win;
          if (!(p > 0)) { out.errors.push(R + ": schedina Presa senza Totale vincita"); continue; }
          e.payout = r2(p);
          if (explicitCash || e.payout < e.amount) e.cash = true;
        }
        const lj = String(g(C.legs)).trim();
        if (lj.startsWith("[")) { try { const L = JSON.parse(lj); if (Array.isArray(L) && L.length) e.legs = L; } catch (_) {} }
        if (/^(s|y|1|true)/i.test(String(g(C.auto)).trim())) e.auto = true;
      }
      out.entries.push(e);
    }
    return out;
  }

  /* --- API GitHub (Contents) --- */
  const apiUrl = c => "https://api.github.com/repos/" + c.repo + "/contents/" + c.path.split("/").map(encodeURIComponent).join("/");
  const hdrs = () => ({ "Accept": "application/vnd.github+json", "Authorization": "Bearer " + token(), "X-GitHub-Api-Version": "2022-11-28" });
  function httpMsg(s) {
    if (s === 401) return "Token non valido o scaduto";
    if (s === 403) return "Il token non ha il permesso Contents: Read and write su questo repository";
    if (s === 404) return "Repository, branch o file non trovato (controlla repo e permessi del token)";
    return "Errore GitHub " + s;
  }
  async function ghGet(c) {
    const u = apiUrl(c) + "?ref=" + encodeURIComponent(c.branch) + "&t=" + Date.now();
    const r = await fetch(u, { headers: hdrs(), cache: "no-store" });
    if (r.status === 404) return { missing: true };
    if (!r.ok) throw new Error(httpMsg(r.status));
    const j = await r.json();
    let bytes;
    if (j.content && j.encoding === "base64") bytes = bytesFromB64(j.content);
    else {
      const r2 = await fetch(u, { headers: Object.assign({}, hdrs(), { Accept: "application/vnd.github.raw+json" }), cache: "no-store" });
      if (!r2.ok) throw new Error(httpMsg(r2.status));
      bytes = new Uint8Array(await r2.arrayBuffer());
    }
    return { sha: j.sha, bytes };
  }
  async function ghPut(c, bytes, sha) {
    const d = new Date();
    const body = { message: "Conto: aggiornamento da app " + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()), content: b64FromBytes(bytes), branch: c.branch };
    if (sha) body.sha = sha;
    const r = await fetch(apiUrl(c), { method: "PUT", headers: Object.assign({ "Content-Type": "application/json" }, hdrs()), body: JSON.stringify(body) });
    if (r.status === 409 || r.status === 422) { const e = new Error("Il file su GitHub è cambiato nel frattempo (o il branch non esiste)"); e.conflict = true; throw e; }
    if (!r.ok) throw new Error(httpMsg(r.status));
    const j = await r.json();
    return j.content.sha;
  }

  /* --- Logica di sincronizzazione --- */
  function schedulePush(ms) {
    if (!token()) return;
    clearTimeout(SY.timer);
    status("pending", "Modifiche in attesa di essere salvate su GitHub…");
    SY.timer = setTimeout(() => sync(false), ms || 2500);
  }
  async function doPush(c, sha, local) {
    const nsha = await ghPut(c, buildBytes(), sha);
    setMeta({ sha: nsha, hash: hash(canon(local)) });
    SY.retries = 0;
    status("ok", okMsg());
  }
  async function adopt(c, remote, p) {
    storeRaw(p.entries);
    setMeta({ sha: remote.sha, hash: hash(canon(p.entries)) });
    if (root && root.isConnected) refresh();
    if (p.generated) await doPush(c, remote.sha, p.entries); // scrive gli ID alle righe aggiunte a mano
    else status("ok", okMsg());
  }
  async function pushFlow(c, remote, p, local, interactive) {
    if (!local.length && p.entries.length) {
      if (!interactive) { status("warn", "Il Conto di questo dispositivo è vuoto ma su GitHub ci sono " + p.entries.length + " voci: premi «Sincronizza» per scegliere."); return; }
      if (!confirm("Il Conto di questo dispositivo è vuoto, ma il file su GitHub contiene " + p.entries.length + " voci.\n\nOK = svuota anche il file su GitHub\nAnnulla = ripristina le voci da GitHub")) { await adopt(c, remote, p); return; }
    }
    await doPush(c, remote.sha, local);
  }
  async function conflict(c, remote, p, local, interactive) {
    if (!interactive) { status("warn", "Il file su GitHub e il Conto di questo dispositivo sono diversi: premi «Sincronizza» per scegliere quale tenere."); return; }
    if (confirm("Il file Excel su GitHub (" + p.entries.length + " voci) è diverso dal Conto di questo dispositivo (" + local.length + " voci).\n\nOK = usa il file di GitHub (le modifiche non sincronizzate di questo dispositivo andranno perse)\nAnnulla = scegli di tenere questo dispositivo")) { await adopt(c, remote, p); return; }
    if (confirm("Sovrascrivere il file Excel su GitHub con i dati di questo dispositivo?")) await doPush(c, remote.sha, local);
    else status("warn", "Sincronizzazione sospesa: premi «Sincronizza» per scegliere quale versione tenere.");
  }

  async function sync(interactive) {
    if (SY.busy) { SY.again = true; return; }
    if (!window.XLSX) { status("err", "Libreria Excel non disponibile"); return; }
    if (!token()) { status("off", "Salvataggio su GitHub non attivo: inserisci il token in Impostazioni → Aggiornamento dati."); return; }
    clearTimeout(SY.timer);
    SY.busy = true; SY.last = Date.now();
    status("busy", "Sincronizzazione con GitHub…");
    try {
      const c = cfg(), local = load(), lh = hash(canon(local)), m = meta();
      const remote = await ghGet(c);
      if (remote.missing) {
        await doPush(c, undefined, local); // il file non esiste ancora: lo crea
      } else {
        const p = parseWorkbook(remote.bytes);
        if (p.errors.length) {
          status("err", "Excel su GitHub da correggere — " + p.errors[0] + (p.errors.length > 1 ? " (+" + (p.errors.length - 1) + " altri errori)" : "") + ". Finché non lo correggi non sovrascrivo nulla.");
        } else {
          const rh = hash(canon(p.entries));
          const remoteChanged = !m || m.sha !== remote.sha;
          const localDirty = !m || m.hash !== lh;
          if (!p.generated && rh === lh) { setMeta({ sha: remote.sha, hash: lh }); status("ok", okMsg()); }
          else if (remoteChanged) {
            if (!localDirty || (!m && !local.length)) await adopt(c, remote, p);
            else await conflict(c, remote, p, local, interactive);
          }
          else if (localDirty) await pushFlow(c, remote, p, local, interactive);
          else if (p.generated) await doPush(c, remote.sha, local);
          else status("ok", okMsg());
        }
      }
    } catch (e) {
      if (e && e.conflict && SY.retries < 2) { SY.retries++; SY.again = true; status("busy", "File cambiato su GitHub, riprovo…"); }
      else if (e instanceof TypeError) status("warn", "Rete non disponibile: le modifiche restano su questo dispositivo e verranno inviate appena possibile.");
      else status("err", (e && e.message) || "Errore di sincronizzazione");
    } finally {
      SY.busy = false;
      if (SY.again) { SY.again = false; setTimeout(() => sync(false), 800); }
    }
  }

  async function resetExcel() {
    if (!confirm("Azzerare il Conto?\n\nVerranno cancellate TUTTE le voci da questo dispositivo e dal file Excel su GitHub. Non si può annullare.")) return;
    clearTimeout(SY.timer);
    for (let i = 0; i < 20 && SY.busy; i++) await new Promise(r => setTimeout(r, 500));
    storeRaw([]);
    if (root && root.isConnected) refresh();
    if (!token() || !window.XLSX) { status("warn", "Conto azzerato su questo dispositivo. Per svuotare anche il file Excel su GitHub serve il token (Impostazioni → Aggiornamento dati)."); return; }
    SY.busy = true; SY.last = Date.now();
    status("busy", "Azzero il file Excel su GitHub…");
    try {
      const c = cfg(), remote = await ghGet(c);
      await doPush(c, remote.missing ? undefined : remote.sha, []);
      status("ok", "Conto azzerato e file Excel svuotato — " + okMsg());
    } catch (e) {
      const why = e instanceof TypeError ? "rete non disponibile" : ((e && e.message) || "errore");
      status("err", "Conto azzerato qui, ma il file su GitHub non è stato svuotato (" + why + "). Premi «Sincronizza» per riprovare.");
    } finally { SY.busy = false; }
  }

  function syncBarHtml() {
    const c = cfg();
    const link = "https://github.com/" + c.repo + "/blob/" + c.branch + "/" + c.path;
    return `
      <div class="cg-card ct-sync">
        <div class="ct-sync-top">
          <div id="ct-sync-msg" class="ct-sync-msg" data-k="${SY.kind}">${esc((ICON[SY.kind] || "") + " " + (SY.msg || "Controllo GitHub…"))}</div>
          <div class="ct-sync-btns">
            <button class="cg-btn ct-mini" data-ct="sync" type="button">☁️ Sincronizza</button>
            <a class="cg-btn ct-mini" href="${esc(link)}" target="_blank" rel="noopener" style="text-decoration:none">📄 Apri su GitHub</a>
            <button class="cg-btn cg-danger ct-mini" data-ct="reset-excel" type="button">🗑️ Azzera Excel</button>
          </div>
        </div>
        <details class="ct-det"><summary>⚙️ Dove viene salvato il file Excel</summary>
          <div class="cg-set">
            <label>Repository<input id="ct-gh-repo" type="text" value="${esc(c.repo)}" placeholder="utente/repo"></label>
            <label>Percorso file<input id="ct-gh-path" type="text" value="${esc(c.path)}" placeholder="data/conto.xlsx"></label>
            <label>Branch<input id="ct-gh-branch" type="text" value="${esc(c.branch)}" placeholder="main"></label>
          </div>
          <div class="cg-row"><button class="cg-btn cg-primary ct-mini" data-ct="sync-save" type="button">💾 Salva e sincronizza</button></div>
          <div class="cg-hint">Il token si inserisce in Impostazioni → Aggiornamento dati e deve avere il permesso <b>Contents: Read and write</b> su questo repository. Se il repo è pubblico, chiunque conosca l'indirizzo può leggere l'Excel: per tenerlo privato usa un repository privato.</div>
        </details>
      </div>`;
  }

  /* ---------- Stili ---------- */
  const st = document.createElement("style");
  st.textContent = `
    .ct-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
    .ct-kpi{background:rgba(7,26,54,.72);border:1px solid rgba(56,189,248,.24);border-radius:14px;padding:10px 12px}
    .ct-kl{font-size:calc(10px * var(--cg-fs,1));text-transform:uppercase;letter-spacing:.07em;color:#86b3d8}
    .ct-kv{font-size:calc(17px * var(--cg-fs,1));font-weight:800;margin-top:3px}
    .ct-big{font-family:Orbitron,sans-serif;font-size:calc(21px * var(--cg-fs,1));color:#67e8f9}
    .ct-pos{color:#34d399}.ct-neg{color:#f87171}.ct-amber{color:#fbbf24}.ct-cy{color:#22d3ee}.ct-or{color:#fb923c}
    .ct-dim{color:#86b3d8}.ct-s{font-size:calc(11px * var(--cg-fs,1));font-weight:400}
    .ct-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
    .ct-head h3,.cg-card h3{margin:0;font-family:Orbitron,sans-serif;font-size:calc(14px * var(--cg-fs,1));letter-spacing:.04em}
    .ct-seg{display:flex;border:1px solid rgba(56,189,248,.3);border-radius:999px;overflow:hidden;flex-wrap:wrap}
    .ct-seg button{background:transparent;border:0;color:#b4d6f2;padding:6px 12px;font-size:calc(12px * var(--cg-fs,1));font-weight:700;cursor:pointer}
    .ct-seg button.on{background:linear-gradient(135deg,#0891b2,#2563eb);color:#fff}
    .ct-sel,.ct-form input,.ct-form select{background:rgba(2,12,30,.8);color:#e6f4ff;border:1px solid rgba(56,189,248,.3);border-radius:8px;padding:7px 8px;font-size:calc(13px * var(--cg-fs,1));font-family:inherit;width:100%}
    .ct-sel{width:auto}
    .ct-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:10px}
    .ct-fields label{display:flex;flex-direction:column;gap:4px;font-size:calc(10px * var(--cg-fs,1));text-transform:uppercase;letter-spacing:.06em;color:#86b3d8}
    .ct-wide{grid-column:1/-1}
    .ct-form[data-type=deposito] .ct-sch,.ct-form[data-type=prelievo] .ct-sch{display:none!important}
    .ct-l-mov{display:none}
    .ct-form:not([data-type=schedina]) .ct-l-mov{display:inline}
    .ct-form:not([data-type=schedina]) .ct-l-sch{display:none}
    .ct-err{color:#f87171;font-size:calc(12px * var(--cg-fs,1));min-height:16px;margin-bottom:6px}
    .ct-svg{width:100%;height:auto;display:block}
    .ct-legend{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:calc(11px * var(--cg-fs,1));color:#b4d6f2;margin-top:6px}
    .ct-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:3px}
    .ct-row{display:grid;grid-template-columns:52px 1fr auto;gap:8px 10px;align-items:start;padding:10px 10px 10px 12px;margin:6px 0;border-radius:12px;background:rgba(7,26,54,.6);border:1px solid color-mix(in srgb,var(--c) 40%,transparent);border-left:4px solid var(--c)}
    .ct-date{font-weight:800;font-size:calc(14px * var(--cg-fs,1));line-height:1.2}
    .ct-chip{font-size:calc(10px * var(--cg-fs,1));font-weight:800;padding:2px 8px;border-radius:999px;color:var(--c);border:1px solid var(--c);background:color-mix(in srgb,var(--c) 16%,transparent)}
    .ct-note{font-size:calc(12px * var(--cg-fs,1));color:#b4d6f2}
    .ct-amt{text-align:right;font-weight:800;font-size:calc(15px * var(--cg-fs,1));white-space:nowrap}
    .ct-act{grid-column:2/-1;display:flex;gap:6px;flex-wrap:wrap}
    .ct-ab{background:transparent;border:1px solid var(--c,rgba(56,189,248,.35));color:#e6f4ff;border-radius:8px;padding:3px 9px;font-size:calc(11px * var(--cg-fs,1));font-weight:700;cursor:pointer}
    .ct-det{font-size:calc(11px * var(--cg-fs,1));color:#b4d6f2;margin-top:3px}.ct-det summary{cursor:pointer;color:#67e8f9}
    .ct-mini{padding:4px 10px!important;font-size:calc(11px * var(--cg-fs,1))!important}
    .ct-sync-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
    .ct-sync-msg{font-size:calc(12px * var(--cg-fs,1));color:#b4d6f2;flex:1 1 220px}
    .ct-sync-msg[data-k=ok]{color:#6ee7b7}.ct-sync-msg[data-k=err]{color:#fca5a5}.ct-sync-msg[data-k=warn]{color:#fcd34d}
    .ct-sync-btns{display:flex;gap:6px;flex-wrap:wrap}
    .ct-sync .ct-det{margin-top:10px}
    .ct-empty{text-align:center;color:#86b3d8;font-size:calc(13px * var(--cg-fs,1));padding:22px}
  `;
  document.head.appendChild(st);

  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - SY.last > 20000) sync(false); });
  const boot = () => setTimeout(() => sync(false), 2000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.CGConto = { render, getSummary, addFromSchedina, fmt, sync, resetExcel, __xlsx: { build: buildWorkbook, parse: parseWorkbook, canon, hash } };
})();
