#!/usr/bin/env python3
"""Collecte des offres d'emploi Novojob Côte d'Ivoire.

Parcourt https://www.novojob.com/cote-d-ivoire/offres-d-emploi?limitstart=N (robots.txt l'autorise),
ouvre chaque offre absente du registre et lit ses données structurées JobPosting.
La vraie date limite est cherchée dans le texte (« jusqu'au 15/12/2026 ») : le champ validThrough de
Novojob est une valeur par défaut (publication + 3 mois). Sans date lisible, l'offre est gardée
avec une limite estimée à 30 jours après sa publication.

Usage : novojob.py <registre.json> <sortie.json> [pages_max=40] [pause=0.6]
"""
import html, json, re, sys, time
from datetime import date, timedelta
from pathlib import Path
import requests

sys.path.insert(0, str(Path(__file__).parent))
from commun import offre_vide, nettoyer, est_cote_divoire, extraire_contacts, aujourdhui, trouver_date_limite

BASE = "https://www.novojob.com"
UA = {"User-Agent": "Mozilla/5.0 (compatible; HSA-veille-emploi/1.0)"}


def journal(*a):
    print(*a, file=sys.stderr, flush=True)


def lire(url, s):
    for essai in range(3):
        try:
            r = s.get(url, headers=UA, timeout=(10, 25))
            if r.status_code == 200:
                return r.text
            if r.status_code in (403, 404):
                return None
        except requests.RequestException:
            pass
        time.sleep(3 * (essai + 1))
    return None


def texte(h):
    t = re.sub(r"<br\s*/?>|</p>|</li>|</div>|</h\d>", "\n", h or "", flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    return "\n".join(nettoyer(l) for l in t.split("\n") if nettoyer(l))


def niveau(s):
    """« Master 1, Licence  Bac + 4| Master 2, Bac + 5 » -> « BAC+4, BAC+5 »."""
    s = s or ""
    n = list(dict.fromkeys(f"BAC+{x}" for x in re.findall(r"bac\s*\+\s*(\d)", s, re.I)))
    if n:
        return ", ".join(n)
    if re.search(r"\bbac\b", s, re.I):
        return "BAC"
    return nettoyer(s)[:40]


def analyser(url, h):
    jp = None
    for bloc in re.findall(r'<script[^>]*ld\+json[^>]*>(.*?)</script>', h, re.S):
        try:
            d = json.loads(bloc)
        except ValueError:
            continue
        if isinstance(d, dict) and d.get("@type") == "JobPosting":
            jp = d
            break
    if not jp:
        return None
    ident = str((jp.get("identifier") or {}).get("value") or re.search(r"/(\d+)-", url).group(1))
    o = offre_vide("novojob", ident)
    o["titre"] = nettoyer(html.unescape(jp.get("title", "")))
    org = jp.get("hiringOrganization") or {}
    if isinstance(org, list):
        org = org[0] if org else {}
    o["employeur"] = nettoyer(html.unescape(org.get("name", "")))
    o["logo_url"] = org.get("logo", "")
    loc = jp.get("jobLocation") or {}
    if isinstance(loc, list):
        loc = loc[0] if loc else {}
    adr = loc.get("address") or {}
    o["lieu"] = nettoyer(", ".join(x for x in (adr.get("addressLocality"), adr.get("addressCountry")) if x))
    o["zone"] = adr.get("addressCountry", "")
    o["pays_code"] = "CI" if "ivoire" in o["zone"].lower() else ""
    o["secteur"] = jp.get("industry", "")
    o["niveau"] = niveau(jp.get("educationRequirements", ""))
    et = jp.get("employmentType") or []
    o["emploi_type"] = et[0] if isinstance(et, list) and et else (et or "")
    o["date_publication"] = jp.get("datePosted", "")
    o["texte"] = texte(jp.get("description", ""))
    o["lien_source"] = url
    try:
        ref = date.fromisoformat(o["date_publication"])
    except ValueError:
        ref = date.fromisoformat(aujourdhui())
    o["date_limite"] = trouver_date_limite(o["texte"], ref)
    if not o["date_limite"]:
        o["date_limite"] = (ref + timedelta(days=30)).isoformat()
        o["limite_estimee"] = True
    o.update(extraire_contacts(o["texte"]))
    return o


def main():
    reg_f, out_f = Path(sys.argv[1]), Path(sys.argv[2])
    pages_max = int(sys.argv[3]) if len(sys.argv) > 3 else 40
    pause = float(sys.argv[4]) if len(sys.argv) > 4 else 0.6
    reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
    vus = {k for k in reg if k.startswith("novojob:")}
    s = requests.Session()
    urls, ids = [], set()
    for p in range(pages_max):
        h = lire(f"{BASE}/cote-d-ivoire/offres-d-emploi?limitstart={p * 10}", s)
        if not h:
            break
        trouv = re.findall(r'(https://www\.novojob\.com/cote-d-ivoire/offres-d-emploi/offre-d-emploi/cote-d-ivoire/[^"\s]*?/?(\d+)-[a-z0-9\-]+)', h)
        nouv = list({i: (u, i) for u, i in trouv if i not in ids}.values())
        if not nouv:
            break
        for u, i in nouv:
            ids.add(i)
            if f"novojob:{i}" not in vus:
                urls.append(u)
        time.sleep(pause)
    today = aujourdhui()
    limite_pub = (date.fromisoformat(today) - timedelta(days=45)).isoformat()
    offres, stats = [], {"lues": 0, "hors_ci": 0, "expirees": 0, "illisibles": 0, "anciennes": 0}
    for n, u in enumerate(urls, 1):
        if n % 50 == 0:
            journal(f"{n}/{len(urls)} offres lues, {len(offres)} gardées")
        h = lire(u, s)
        time.sleep(pause)
        try:
            o = analyser(u, h) if h else None
        except Exception as e:  # une fiche mal formée ne doit pas arrêter la collecte
            journal("illisible", u, e)
            o = None
        stats["lues"] += 1
        if not o or not o["titre"]:
            stats["illisibles"] += 1
            continue
        if not est_cote_divoire(o):
            stats["hors_ci"] += 1
            continue
        if o["date_publication"] and o["date_publication"] < limite_pub:
            stats["anciennes"] += 1
            continue
        if o["date_limite"] < today:
            stats["expirees"] += 1
            continue
        offres.append(o)
    out_f.write_text(json.dumps(offres, ensure_ascii=False, indent=1))
    stats["gardees"] = len(offres)
    stats["pages_offres"] = len(urls)
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
