import difflib, json, os, re, time
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin
from bs4 import BeautifulSoup
import pandas as pd
import requests

FD_URL = "https://" + "www.football-data.co.uk/"
SV_URL = "https://" + "giochi.softvision.it/Campionati-Calcio/Calendario/"
SEASON = "2627"
SV_SEASON = "16"   # Softvision: Stagione=16 -> 2026/2027
OUT = "data"
EURO_XLSX = "all-euro-data-2026-2027.xlsx"
HDR = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}

LEAGUES = {
    "I1": ("Italia", "🇮🇹", "Serie A", "Italia/Serie-A"),
    "I2": ("Italia", "🇮🇹", "Serie B", "Italia/Serie-B"),
    "E0": ("Inghilterra", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "Premier League", "Inghilterra/Premiere-League"),
    "E1": ("Inghilterra", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "Championship", "Inghilterra/Inghilterra-I-Divisione"),
    "E2": ("Inghilterra", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "League One", "Inghilterra/League-One"),
    "E3": ("Inghilterra", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "League Two", "Inghilterra/League-Two"),
    "EC": ("Inghilterra", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "National League", "Inghilterra/Conference"),
    "SC0": ("Scozia", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "Premiership", "Scozia/Premier-League"),
    "SC1": ("Scozia", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "Championship", "Scozia/Scopa-I-Divisione"),
    "SC2": ("Scozia", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "League One", "Scozia/Second-Division"),
    "SC3": ("Scozia", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "League Two", "Scozia/Third-Division"),
    "SP1": ("Spagna", "🇪🇸", "La Liga", "Spagna/Spagna-Liga-1"),
    "SP2": ("Spagna", "🇪🇸", "Segunda Division", "Spagna/Spagna-Liga-2"),
    "D1": ("Germania", "🇩🇪", "Bundesliga", "Germania/Bundesliga-1"),
    "D2": ("Germania", "🇩🇪", "2. Bundesliga", "Germania/Bundesliga-2"),
    "F1": ("Francia", "🇫🇷", "Ligue 1", "Francia/Le-Championnat"),
    "F2": ("Francia", "🇫🇷", "Ligue 2", "Francia/Francia-II-Divisione"),
    "N1": ("Paesi Bassi", "🇳🇱", "Eredivisie", "Olanda/Eredivisie"),
    "B1": ("Belgio", "🇧🇪", "Pro League", "Belgio/Jupiler-League"),
    "P1": ("Portogallo", "🇵🇹", "Liga Portugal", "Portogallo/Super-Liga"),
    "T1": ("Turchia", "🇹🇷", "Super Lig", "Turchia/Super-Lig"),
    "G1": ("Grecia", "🇬🇷", "Super League", "Grecia/Souper-Ligka-Ellada"),
}

ALIASES = {
    "man utd": "Man United", "manchester utd": "Man United", "manchester united": "Man United",
    "man city": "Man City", "manchester city": "Man City",
    "nottm forest": "Nott'm Forest", "nottingham forest": "Nott'm Forest", "nottingham": "Nott'm Forest",
    "wolverhampton": "Wolves", "west ham": "West Ham", "tottenham": "Tottenham",
    "brighton": "Brighton", "leicester": "Leicester", "newcastle": "Newcastle",
    "sheffield utd": "Sheffield United", "sheffield wed": "Sheffield Weds",
    "atletico madrid": "Ath Madrid", "atl. madrid": "Ath Madrid",
    "athletic bilbao": "Ath Bilbao", "ath. bilbao": "Ath Bilbao",
    "real sociedad": "Sociedad", "real betis": "Betis", "celta vigo": "Celta",
    "rayo vallecano": "Vallecano", "espanyol": "Espanol", "alaves": "Alaves", "leganes": "Leganes",
    "bayern monaco": "Bayern Munich", "bayern": "Bayern Munich",
    "borussia dortmund": "Dortmund", "bayer leverkusen": "Leverkusen",
    "eintracht francoforte": "Ein Frankfurt", "monchengladbach": "M'gladbach", "b. monchengladbach": "M'gladbach",
    "st. pauli": "St Pauli", "psg": "Paris SG", "paris saint germain": "Paris SG",
    "st. etienne": "St Etienne", "saint etienne": "St Etienne",
    "stade brestois": "Brest", "brestois": "Brest", "stade rennais": "Rennes",
}

def ndate(v):
    if v is None or (isinstance(v, float) and pd.isna(v)): return ""
    if isinstance(v, (pd.Timestamp, datetime)): return v.strftime("%d/%m/%Y")
    if isinstance(v, (int, float)):
        return (datetime(1899, 12, 30, tzinfo=timezone.utc) + timedelta(days=int(float(v)))).strftime("%d/%m/%Y")
    s = str(v).strip()
    if not s or s.lower() in {"nan", "nat", "none"}: return ""
    p = s.replace("T", " ").split().pop(0)
    m = re.fullmatch(r"(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})", p)
    if m:
        y = int(m.group(3)) + (2000 if int(m.group(3)) < 100 else 0)
        return f"{int(m.group(1)):02d}/{int(m.group(2)):02d}/{y:04d}"
    m = re.fullmatch(r"(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})", p)
    if m:
        return f"{int(m.group(3)):02d}/{int(m.group(2)):02d}/{int(m.group(1)):04d}"
    return s

def _norm(t):
    return re.sub(r"[^a-z0-9]", "", str(t).lower())

def nteam(raw, known):
    c = str(raw or "").strip()
    low = c.lower()
    if low in ALIASES: return ALIASES[low]
    if low in known: return known[low]
    n = _norm(c)
    for k, orig in known.items():
        if _norm(k) == n: return orig
    for k, orig in known.items():
        kn = _norm(k)
        if kn and n and (kn in n or n in kn): return orig
    norm_map = {_norm(k): orig for k, orig in known.items()}
    close = difflib.get_close_matches(n, list(norm_map), n=1, cutoff=0.8)
    return norm_map[close[0]] if close else c

def dl(url, dest):
    try:
        r = requests.get(url, headers=HDR, timeout=25)
        if r.status_code != 200:
            print(f"[FD HTTP {r.status_code}] {url}")
            return False
        with open(dest, "wb") as f: f.write(r.content)
        return True
    except Exception as e:
        print(f"[FD ERR] {url}: {e}")
        return False

SCORE_RE = re.compile(r"^\s*(\d{1,2})\s*-\s*(\d{1,2})(?!\d)")
DATE_RE = re.compile(r"(\d{2}/\d{2}/\d{4})")

def _clean(t):
    return re.sub(r"\s+", " ", str(t).replace("\u2013", "-").replace("\u2014", "-")).strip()

def _parse_row(cells):
    """Da una riga di celle estrae (data, casa, trasferta, punteggio|None). Non dipende dall'ordine delle colonne."""
    cells = [_clean(c) for c in cells if _clean(c)]
    date_str, match_txt, score = None, None, None
    for c in cells:
        if date_str is None:
            m = DATE_RE.search(c)
            if m:
                date_str = m.group(1)
                continue
        if match_txt is None and " - " in c and not SCORE_RE.match(c) and re.search(r"[A-Za-z]{2}", c):
            match_txt = c
            continue
        if score is None and SCORE_RE.match(c):
            sc = SCORE_RE.match(c)
            score = (int(sc.group(1)), int(sc.group(2)))
    if not date_str or not match_txt: return None
    h_raw, a_raw = match_txt.split(" - ", 1)
    return date_str, h_raw.strip(), a_raw.strip(), score

def _rows_from_html(html):
    soup = BeautifulSoup(html, "html.parser")
    rows = []
    for tr in soup.find_all("tr"):
        r = _parse_row([td.get_text(" ", strip=True) for td in tr.find_all(["td", "th"])])
        if r: rows.append(r)
    if rows: return rows
    # piano B: la pagina non usa tabelle -> cerco nel testo righe "data  Casa - Trasferta  2 - 1"
    for line in soup.get_text("\n").split("\n"):
        line = _clean(line)
        m = re.match(r"^(\d{2}/\d{2}/\d{4})\D*?\s([^\d]+?)\s-\s([^\d]+?)(?:\s+(\d{1,2})\s*-\s*(\d{1,2}))?\s*$", line)
        if m:
            sc = (int(m.group(4)), int(m.group(5))) if m.group(4) else None
            rows.append((m.group(1), m.group(2).strip(), m.group(3).strip(), sc))
    return rows

def fetch_softvision(slug, code, known, played):
    """Ritorna (partite future, risultati giocati non ancora presenti nei dati di football-data.co.uk)."""
    if not slug: return [], []
    url = urljoin(SV_URL, slug.rstrip("/") + "/") + f"?Stagione={SV_SEASON}"
    try:
        r = requests.get(url, headers=HDR, timeout=25)
        if r.status_code != 200:
            print(f"[SV HTTP {r.status_code}] {url}")
            return [], []
        parsed = _rows_from_html(r.text)
        today = datetime.now().date()
        out, res, seen = [], [], set()
        resolved, dropped = [], set()
        for date_str, h_raw, a_raw, score in parsed:
            h, a = nteam(h_raw, known), nteam(a_raw, known)
            if known and (h.lower() not in known or a.lower() not in known):
                dropped.update(x for x in (h, a) if x.lower() not in known)
                continue   # squadra non di questo campionato -> scarta
            resolved.append((date_str, h, a, score))
        # partite rinviate: compaiono due volte (senza risultato alla data originale, con risultato alla nuova data)
        scored = {(h.lower(), a.lower()) for _, h, a, sc in resolved if sc}
        for date_str, h, a, score in resolved:
            key = (h.lower(), a.lower())
            if key in played or key in seen: continue
            if score is None and key in scored: continue   # c'è già la riga col risultato
            if score:
                try:
                    d = datetime.strptime(date_str, "%d/%m/%Y").date()
                except ValueError:
                    continue
                if d > today: continue            # un risultato con data futura è un errore di lettura
                seen.add(key)
                hg, ag = score
                res.append({"Div": code, "Date": date_str, "Time": "", "HomeTeam": h, "AwayTeam": a,
                            "FTHG": hg, "FTAG": ag, "FTR": "H" if hg > ag else ("A" if hg < ag else "D")})
            else:
                seen.add(key)
                out.append({"Div": code, "Date": date_str, "Time": "15:00", "HomeTeam": h, "AwayTeam": a})
        print(f"[SV OK] {code}: {len(parsed)} righe lette, +{len(out)} partite future, +{len(res)} risultati")
        if dropped:
            print(f"[SV SKIP] {code}: nomi non riconosciuti (aggiungili ad ALIASES): {sorted(dropped)}")
        if not parsed:
            print(f"[SV WARN] {code}: nessuna riga riconosciuta nella pagina {url} (struttura cambiata?)")
        return out, res
    except Exception as e:
        print(f"[SV ERR] {code}: {e}")
        return [], []

def patch_euro_xlsx(path, sv_df):
    """Aggiunge ai fogli del file xlsx i risultati (da Softvision) che football-data.co.uk non ha ancora pubblicato."""
    if sv_df.empty or not os.path.exists(path): return
    try:
        xl = pd.ExcelFile(path)
        sheets = {s: xl.parse(s) for s in xl.sheet_names}
        added = 0
        for code, grp in sv_df.groupby("Div"):
            base = sheets.get(code)
            if base is not None and {"HomeTeam", "AwayTeam", "FTHG"}.issubset(base.columns):
                done = {(str(h).strip().lower(), str(a).strip().lower())
                        for h, a, g in zip(base["HomeTeam"], base["AwayTeam"], base["FTHG"]) if pd.notna(g) and str(g) != ""}
                grp = grp[[(h.lower(), a.lower()) not in done for h, a in zip(grp["HomeTeam"], grp["AwayTeam"])]]
            if grp.empty: continue
            sheets[code] = pd.concat([base, grp], ignore_index=True) if base is not None else grp.reset_index(drop=True)
            added += len(grp)
        if added:
            with pd.ExcelWriter(path, engine="openpyxl") as w:
                for s, df_s in sheets.items(): df_s.to_excel(w, sheet_name=s, index=False)
        print(f"[SV] {added} risultati aggiunti al file xlsx")
    except Exception as e:
        print(f"[SV XLSX ERR] {e}")

def main():
    os.makedirs(OUT, exist_ok=True)
    grouped = {}
    for code, (country, flag, name, _) in LEAGUES.items():
        grouped.setdefault(country, {"country": country, "flag": flag, "leagues": []})["leagues"].append({"code": code, "name": name})
    with open(os.path.join(OUT, "countries_leagues.json"), "w", encoding="utf-8") as f:
        json.dump(list(grouped.values()), f, ensure_ascii=False, indent=2)

    euro_path = os.path.join(OUT, EURO_XLSX)
    if dl(urljoin(FD_URL, f"mmz4281/{SEASON}/{EURO_XLSX}"), euro_path):
        try:
            xl = pd.ExcelFile(euro_path)
            sheets = {}
            for s in xl.sheet_names:
                df_s = xl.parse(s)
                if "Date" in df_s.columns: df_s["Date"] = df_s["Date"].apply(ndate)
                sheets[s] = df_s
            with pd.ExcelWriter(euro_path, engine="openpyxl") as w:
                for s, df_s in sheets.items(): df_s.to_excel(w, sheet_name=s, index=False)
        except Exception as e:
            print(f"[XLSX ERR] {e}")

    fix_path = os.path.join(OUT, "fixtures.xlsx")
    fd_fix = pd.DataFrame()
    if dl(urljoin(FD_URL, "fixtures.xlsx"), fix_path):
        try:
            fd_fix = pd.read_excel(fix_path)
            if "Date" in fd_fix.columns: fd_fix["Date"] = fd_fix["Date"].apply(ndate)
        except Exception as e:
            print(f"[FIX ERR] {e}")

    frames, extra, sv_results = [], [], []
    for code, (country, flag, name, sv_slug) in LEAGUES.items():
        csv_path = os.path.join(OUT, f"{code}.csv")
        known, played = {}, set()
        if dl(f"{FD_URL}mmz4281/{SEASON}/{code}.csv", csv_path):
            df = pd.read_csv(csv_path, encoding="utf-8-sig", on_bad_lines="skip")
            if "Date" in df.columns: df["Date"] = df["Date"].apply(ndate)
            df["Country"], df["Flag"], df["LeagueName"], df["DivCode"] = country, flag, name, code
            df.to_csv(csv_path, index=False, encoding="utf-8")
            frames.append(df)
            for _, r in df.iterrows():
                h, a = str(r.get("HomeTeam", "")).strip(), str(r.get("AwayTeam", "")).strip()
                if h and h.lower() != "nan": known[h.lower()] = h
                if a and a.lower() != "nan": known[a.lower()] = a
                if pd.notna(r.get("FTHG")) and pd.notna(r.get("FTAG")): played.add((h.lower(), a.lower()))

        fut, res = fetch_softvision(sv_slug, code, known, played)
        extra.extend(fut)
        sv_results.extend(res)
        time.sleep(0.4)

    sv_res_df = pd.DataFrame(sv_results).drop_duplicates(subset=["Div", "HomeTeam", "AwayTeam"]) if sv_results else pd.DataFrame()
    patch_euro_xlsx(euro_path, sv_res_df)

    if frames:
        if not sv_res_df.empty:
            frames.append(sv_res_df.assign(DivCode=sv_res_df["Div"]))
        all_df = pd.concat(frames, ignore_index=True)
        all_df.to_csv(os.path.join(OUT, "all_leagues.csv"), index=False, encoding="utf-8")
        print(f"[OK] Salvato all_leagues.csv ({len(all_df)} righe)")

    sv_df = pd.DataFrame(extra) if extra else pd.DataFrame(columns=["Div", "Date", "Time", "HomeTeam", "AwayTeam"])
    if not fd_fix.empty and {"Div", "HomeTeam", "AwayTeam"}.issubset(fd_fix.columns):
        ex = set(zip(fd_fix["Div"].astype(str).str.upper(), fd_fix["HomeTeam"].astype(str).str.lower(), fd_fix["AwayTeam"].astype(str).str.lower()))
        sv_df = sv_df[~sv_df.apply(lambda r: (r["Div"].upper(), r["HomeTeam"].lower(), r["AwayTeam"].lower()) in ex, axis=1)]
        final_fix = pd.concat([fd_fix, sv_df], ignore_index=True)
    else:
        final_fix = sv_df
    final_fix.to_excel(fix_path, index=False, engine="openpyxl")
    if "Div" in final_fix.columns:
        for dv, n in final_fix["Div"].astype(str).str.upper().value_counts().sort_index().items():
            print(f"[FIX] {dv}: {n} partite future")
    print(f"=== Completato: {len(frames)} leghe, {len(final_fix)} partite future ===")

if __name__ == "__main__":
    main()
