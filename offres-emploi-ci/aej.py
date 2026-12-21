#!/usr/bin/env python3
"""Collecte des offres d'emploi de l'Agence Emploi Jeunes (AEJ, Côte d'Ivoire).

Lit la liste paginée https://agenceemploijeunes.ci/offres-emploi?search=e&page=N (données de page
Inertia, robots.txt autorise tout), puis la fiche de chaque offre absente du registre
(description, tâches, profil). La date limite est celle de l'AEJ (date_fin).
Une offre « Entreprise confidentielle » est traitée en recruteur confidentiel.

Usage : aej.py <registre.json> <sortie.json> [pages_max=20] [pause=0.5]
"""
import html, json, re, sys, time
from pathlib import Path
import requests

sys.path.insert(0, str(Path(__file__).parent))
from commun import offre_vide, nettoyer, est_cote_divoire, extraire_contacts, aujourdhui, PAYS_ETRANGERS

BASE = "https://agenceemploijeunes.ci"
UA = {"User-Agent": "Mozilla/5.0 (compatible; HSA-veille-emploi/1.0)"}


def journal(*a):
    print(*a, file=sys.stderr, flush=True)


def page_inertia(url, s):
    for essai in range(3):
        try:
            r = s.get(url, headers=UA, timeout=(10, 25))
            if r.status_code == 200:
                m = re.search(r'data-page="([^"]+)"', r.text)
                return json.loads(html.unescape(m.group(1)))["props"] if m else None
            if r.status_code in (403, 404):
                return None
        except (requests.RequestException, ValueError):
            pass
        time.sleep(3 * (essai + 1))
    return None


def texte(h):
    if isinstance(h, list):
        h = "\n".join(str(x) for x in h)
    t = re.sub(r"<br\s*/?>|</p>|</li>|</div>|</h\d>", "\n", str(h or ""), flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    return "\n".join(nettoyer(l) for l in t.split("\n") if nettoyer(l))


def niveau(s):
    s = (s or "").replace("None", "")
    n = list(dict.fromkeys(f"BAC+{x}" for x in re.findall(r"bac\s*\+\s*(\d)", s, re.I)))
    return ", ".join(n) if n else nettoyer(s).upper()


def main():
    reg_f, out_f = Path(sys.argv[1]), Path(sys.argv[2])
    pages_max = int(sys.argv[3]) if len(sys.argv) > 3 else 20
    pause = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
    reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
    s = requests.Session()
    liste = []
    for p in range(1, pages_max + 1):
        props = page_inertia(f"{BASE}/offres-emploi?search=e&page={p}", s)
        o = (props or {}).get("offres") or {}
        liste += o.get("data") or []
        if not o.get("next_page_url"):
            break
        time.sleep(pause)
    today = aujourdhui()
    offres, stats = [], {"lues": 0, "hors_ci": 0, "expirees": 0, "illisibles": 0, "deja": 0}
    for x in liste:
        if f"aej:{x['id']}" in reg:
            stats["deja"] += 1
            continue
        if not x.get("date_fin") or x["date_fin"] < today:
            stats["expirees"] += 1
            continue
        props = page_inertia(f"{BASE}/offres-emploi/{x['slug']}", s)
        time.sleep(pause)
        stats["lues"] += 1
        d = (props or {}).get("offre")
        if not d:
            stats["illisibles"] += 1
            continue
        o = offre_vide("aej", x["id"])
        o["titre"] = nettoyer(x.get("titre", ""))
        emp = nettoyer(x.get("entreprise") or "")
        o["employeur"] = "" if re.search(r"confidenti", emp, re.I) else emp
        loc = nettoyer(x.get("localisation") or "")
        etranger = any(re.search(rf"\b{re.escape(p)}\b", loc.lower()) for p in PAYS_ETRANGERS)
        o["lieu"] = loc if etranger else f"{loc.title()}, Côte d'Ivoire".lstrip(", ")
        o["zone"] = "" if etranger else "Côte d'Ivoire"
        o["pays_code"] = "" if etranger else "CI"
        o["secteur"] = x.get("secteur", "")
        o["niveau"] = niveau(x.get("niveau_etude"))
        o["contrat"] = x.get("type_contrat", "")
        o["emploi_type"] = "INTERN" if "STAGE" in o["contrat"].upper() else ""
        o["date_publication"] = x.get("date_publication", "")
        o["date_limite"] = x["date_fin"]
        parts = [d.get("description"), d.get("description_taches"), d.get("profil"), d.get("competences")]
        o["texte"] = "\n".join(texte(p) for p in parts if p)
        o["lien_source"] = f"{BASE}/offres-emploi/{x['slug']}"
        o.update(extraire_contacts(o["texte"]))
        if not est_cote_divoire(o):
            stats["hors_ci"] += 1
            continue
        offres.append(o)
    out_f.write_text(json.dumps(offres, ensure_ascii=False, indent=1))
    stats["gardees"] = len(offres)
    stats["liste"] = len(liste)
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
