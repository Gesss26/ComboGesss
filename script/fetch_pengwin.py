#!/usr/bin/env python3
"""
Scarica le 5 immagini "Studio Top Campionati" di Pengwin da mondopengwin.it,
le legge con OCR (tesseract) e scrive pengwin.json per l'app ComboGesss.

Uso:
  python scripts/fetch_pengwin.py                       # scarica dal sito
  python scripts/fetch_pengwin.py --file img1.png ...   # test su immagini locali

Dipendenze: requests, beautifulsoup4, pillow, pytesseract + il programma tesseract.
"""
import argparse, io, json, os, re, sys
from datetime import datetime, timezone
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup
from PIL import Image
import pytesseract

PAGE_URL = "https://www.mondopengwin.it/studio-top-campionati/"
OUT_DEFAULT = "pengwin.json"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept-Language": "it-IT,it;q=0.9,en;q=0.5",
}

# (regex sul titolo letto dall'immagine, id, nome)
LEAGUES = [
    (r"SERIE\s*A|SERIEA", "I1", "Serie A"),
    (r"PREMIER", "E0", "Premier League"),
    (r"LA\s*LIGA|LALIGA|\bLIGA\b", "SP1", "La Liga"),
    (r"BUNDES", "D1", "Bundesliga"),
    (r"LIGUE", "F1", "Ligue 1"),
]

# Geometria del template Pengwin, misurata su 1024x576 (si scala in base alla larghezza)
BASE_W = 1024
ROW0, ROW_PITCH, ROW_H, MAX_ROWS = 118, 40, 34, 12
COLS = {"date": (36, 100), "time": (109, 174), "home": (225, 425),
        "away": (476, 676), "pick": (727, 988)}


def prep(img, box, dark_text=False):
    c = img.crop(box)
    c = c.resize((c.width * 4, c.height * 4), Image.LANCZOS).convert("L")
    if dark_text:   # testo scuro su sfondo chiaro (colonna data)
        return c.point(lambda p: 0 if p < 120 else 255)
    return c.point(lambda p: 0 if p > 215 else 255)  # testo bianco su azzurro


def ocr(img, box, psm=7, whitelist=None, dark_text=False):
    cfg = f"--psm {psm}"
    if whitelist:
        cfg += f" -c tessedit_char_whitelist={whitelist}"
    return pytesseract.image_to_string(prep(img, box, dark_text), config=cfg).strip()


def scale_box(s, x0, y0, x1, y1):
    return (int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s))


def read_header(img):
    s = img.width / BASE_W
    txt = pytesseract.image_to_string(
        prep(img, scale_box(s, 120, 35, 900, 95)), config="--psm 6").upper()
    lg = next(((i, n) for rx, i, n in LEAGUES if re.search(rx, txt)), None)
    m = re.search(r"(\d{1,2})\s*[°º]?\s*GIORNATA", txt)
    return lg, (int(m.group(1)) if m else None)


def norm_pick(p):
    p = re.sub(r"\s+", " ", p.upper()).strip(" -_|")
    p = re.sub(r"^\.+|\.{2,}$", "", p)
    p = re.sub(r"^[TI](?=X\b)", "1", p)          # "TX" / "IX"  -> "1X"
    p = re.sub(r"^(1|2)(?=[A-Z]{3})", r"\1 ", p)  # "1CORNER"   -> "1 CORNER"
    p = re.sub(r"CART\.?(?=\s|$)|CART,", "CART.", p)
    return p


def norm_date(d):
    m = re.search(r"(\d{1,2})\s*/\s*(\d{1,2})", d)
    return f"{int(m.group(1)):02d}/{int(m.group(2)):02d}" if m else ""


def norm_time(t):
    m = re.search(r"(\d{1,2})[:.](\d{2})", t)
    return f"{int(m.group(1)):02d}:{m.group(2)}" if m else ""


def parse_image(img):
    """Ritorna (lega, giornata, partite) oppure None se non è una tabella Pengwin."""
    img = img.convert("RGB")
    lg, rnd = read_header(img)
    if not lg:
        return None
    s = img.width / BASE_W
    matches = []
    for r in range(MAX_ROWS):
        y = ROW0 + r * ROW_PITCH
        if (y + ROW_H) * s > img.height:
            break
        cell = lambda k, **kw: ocr(img, scale_box(s, COLS[k][0], y, COLS[k][1], y + ROW_H), **kw)
        home = re.sub(r"[^A-Z0-9 .'’-]", "", cell("home").upper()).strip()
        away = re.sub(r"[^A-Z0-9 .'’-]", "", cell("away").upper()).strip()
        if len(home) < 3 or len(away) < 3:
            continue
        date = norm_date(cell("date", whitelist="0123456789/", dark_text=True))
        if not date:  # secondo tentativo: soglia diversa, poi eredita dalla riga sopra
            box = scale_box(s, COLS["date"][0], y, COLS["date"][1], y + ROW_H)
            c = img.crop(box).resize(((box[2] - box[0]) * 4, (box[3] - box[1]) * 4), Image.LANCZOS).convert("L")
            for th in (90, 140, 170):
                t = pytesseract.image_to_string(c.point(lambda p, th=th: 0 if p < th else 255),
                                                config="--psm 7 -c tessedit_char_whitelist=0123456789/")
                date = norm_date(t)
                if date:
                    break
        if not date and matches:
            date = matches[-1]["date"]
        matches.append({
            "date": date,
            "time": norm_time(cell("time", whitelist="0123456789:")),
            "home": home, "away": away,
            "pick": norm_pick(cell("pick")),
        })
    return lg, rnd, matches


def unsized(url):
    """WordPress: toglie il suffisso -300x169 per avere l'immagine originale."""
    return re.sub(r"-\d+x\d+(?=\.(?:png|jpe?g|webp)(?:\?|$))", "", url, flags=re.I)


def candidate_urls(html, base):
    soup = BeautifulSoup(html, "html.parser")
    found = []
    for tag in soup.find_all(["img", "a", "source", "meta"]):
        for attr in ("src", "data-src", "data-lazy-src", "data-orig-file", "data-large-file",
                     "href", "content", "srcset", "data-srcset"):
            v = tag.get(attr)
            if not v:
                continue
            parts = [p.strip().split(" ")[0] for p in v.split(",")] if "srcset" in attr else [v]
            for p in parts:
                if re.search(r"\.(png|jpe?g|webp)(\?|$)", p, re.I):
                    u = urljoin(base, p)
                    found += [unsized(u), u]
    seen, out = set(), []
    for u in found:
        if u not in seen:
            seen.add(u); out.append(u)
    pg = [u for u in out if "pengwin" in u.lower()]
    rest = [u for u in out if "wp-content/uploads" in u and u not in pg]
    return (pg + rest)[:60]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=PAGE_URL)
    ap.add_argument("--out", default=OUT_DEFAULT)
    ap.add_argument("--file", nargs="*", help="immagini locali (test)")
    a = ap.parse_args()

    sources = []  # (url_o_path, PIL.Image)
    if a.file:
        sources = [(f, Image.open(f)) for f in a.file]
    else:
        try:
            r = requests.get(a.url, headers=HEADERS, timeout=30)
            r.raise_for_status()
        except Exception as e:
            print(f"[pengwin] pagina non raggiungibile: {e}", file=sys.stderr)
            return 0  # non rompe il workflow: resta il vecchio pengwin.json
        for u in candidate_urls(r.text, a.url):
            try:
                ir = requests.get(u, headers=HEADERS, timeout=30)
                if ir.ok and ir.headers.get("content-type", "").startswith("image"):
                    im = Image.open(io.BytesIO(ir.content))
                    if im.width >= 700:
                        sources.append((u, im))
            except Exception:
                continue

    old = {}
    if os.path.exists(a.out):
        try:
            old = {l["id"]: l for l in json.load(open(a.out, encoding="utf-8")).get("leagues", [])}
        except Exception:
            pass

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    got = {}
    for url, im in sources:
        try:
            res = parse_image(im)
        except Exception as e:
            print(f"[pengwin] OCR fallito su {url}: {e}", file=sys.stderr)
            continue
        if not res:
            continue
        (lid, name), rnd, matches = res
        if lid in got or not matches:
            continue
        got[lid] = {"id": lid, "name": name, "round": rnd, "image": url if url.startswith("http") else "",
                    "fetched": now, "matches": matches}
        print(f"[pengwin] {name}: {len(matches)} partite (giornata {rnd})")
        if len(got) == len(LEAGUES):
            break

    if not got:
        print("[pengwin] nessuna tabella riconosciuta: pengwin.json invariato", file=sys.stderr)
        return 0

    old.update(got)
    order = [i for _, i, _ in LEAGUES]
    data = {"updated": now, "source": a.url,
            "leagues": [old[i] for i in order if i in old]}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
