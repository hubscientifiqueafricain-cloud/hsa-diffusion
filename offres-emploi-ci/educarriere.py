#!/usr/bin/env python3
"""Collecte des offres d'emploi EduCarrière (Côte d'Ivoire).

Parcourt https://emploi.educarriere.ci/page/all/N, ouvre chaque offre absente du registre,
lit ses données structurées JobPosting et le texte de l'offre, garde les offres situées en
Côte d'Ivoire dont la date limite n'est pas passée.

Usage : educarriere.py <registre.json> <sortie.json> [pages_max=60] [pause=0.6]
Sortie : liste d'offres au format commun (voir commun.py).
"""
import html, json, re, sys, time
from datetime import date
from pathlib import Path
import requests

sys.path.insert(0, str(Path(__file__).parent))
from commun import offre_vide, nettoyer, est_cote_divoire, extraire_contacts, aujourdhui

BASE = "https://emploi.educarriere.ci"
UA = {"User-Agent": "Mozilla/5.0 (compatible; HSA-veille-emploi/1.0)"}


def journal(*a):
    print(*a, file=sys.stderr, flush=True)


def lire(url, s):
    for essai in range(3):
        try:
            r = s.get(url, headers=UA, timeout=(10, 25))
            if r.status_code == 200:
                return r.text
            if r.status_code == 404:
                return None
        except requests.RequestException:
            pass
        time.sleep(3 * (essai + 1))
    return None


def texte_lignes(h):
    t = re.sub(r"<script.*?</script>|<style.*?</style>|<!--.*?-->", "", h, flags=re.S)
    t = re.sub(r"<br\s*/?>|</p>|</li>|</div>|</h\d>", "\n", t, flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    return [l.strip() for l in t.split("\n") if l.strip()]


def champ(lignes, nom):
    for i, l in enumerate(lignes[:-1]):
        if l == nom:
            return lignes[i + 1]
    return ""


def analyser(url, h):
    m = re.search(r'<script type="application/ld\+json">(\{"@context":"https://schema.org/","@type":"JobPosting".*?)</script>', h, re.S)
    if not m:
        return None
    try:
        jp = json.loads(m.group(1))
    except json.JSONDecodeError:
        return None
    lignes = texte_lignes(h)
    # Corps de l'offre : de « Détails de l'offre » à l'avis aux candidats.
    try:
        d = lignes.index("Détails de l'offre") + 1
    except ValueError:
        d = 0
    f = next((i for i in range(d, len(lignes)) if lignes[i].startswith("🔔") or lignes[i].startswith("Mots-clés")), len(lignes))
    corps = [l for l in lignes[d:f] if l not in ("-->",)]
    adr = (jp.get("jobLocation") or {}).get("address") or {}
    o = offre_vide("educarriere", str((jp.get("identifier") or {}).get("value") or re.search(r"offre-(\d+)", url).group(1)))
    o["titre"] = nettoyer(jp.get("title", "")).replace("\\'", "'")
    o["employeur"] = nettoyer((jp.get("hiringOrganization") or {}).get("name", "")).replace("\\'", "'")
    o["logo_url"] = (jp.get("hiringOrganization") or {}).get("logo") or ""
    o["emploi_type"] = jp.get("employmentType") or ""
    o["lieu"] = nettoyer(adr.get("streetAddress") or "")
    o["zone"] = nettoyer(adr.get("addressLocality") or "")
    o["pays_code"] = adr.get("addressCountry") or ""
    o["secteur"] = nettoyer(jp.get("industry") or champ(lignes, "Secteur"))
    o["niveau"] = champ(lignes, "Niveau")
    o["contrat"] = "Stage" if re.search(r"\bstag", o["titre"], re.I) else ""
    o["date_publication"] = (jp.get("datePosted") or "")[:10]
    o["date_limite"] = (jp.get("validThrough") or "")[:10]
    o["texte"] = "\n".join(corps)
    o["lien_source"] = url
    o.update(extraire_contacts(o["texte"]))
    return o


def main():
    reg_f, out_f = Path(sys.argv[1]), Path(sys.argv[2])
    pages_max = int(sys.argv[3]) if len(sys.argv) > 3 else 60
    pause = float(sys.argv[4]) if len(sys.argv) > 4 else 0.6
    reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
    vus = {k for k in reg if k.startswith("educarriere:")}
    s = requests.Session()
    urls, deja_suite = [], 0
    for p in range(1, pages_max + 1):
        h = lire(f"{BASE}/page/all" + (f"/{p}" if p > 1 else ""), s)
        if not h:
            break
        trouv = list(dict.fromkeys(re.findall(r'href="(https://emploi\.educarriere\.ci/offre-(\d+)-[^"]+\.html)"', h)))
        if not trouv:
            break
        nouv = [(u, i) for u, i in trouv if f"educarriere:{i}" not in vus]
        urls += [u for u, i in nouv if u not in urls]
        # Les pages sont triées du plus récent au plus ancien (hors offres épinglées) :
        # trois pages de suite sans nouveauté = on a rattrapé le dernier passage.
        deja_suite = deja_suite + 1 if not nouv else 0
        if deja_suite >= 3:
            break
        if p % 5 == 0:
            journal(f"page {p} : {len(urls)} offres à lire")
        time.sleep(pause)
    today = aujourdhui()
    offres, stats = [], {"lues": 0, "hors_ci": 0, "expirees": 0, "illisibles": 0}
    for n, u in enumerate(urls, 1):
        if n % 50 == 0:
            journal(f"{n}/{len(urls)} offres lues, {len(offres)} gardées")
        h = lire(u, s)
        time.sleep(pause)
        if not h:
            stats["illisibles"] += 1
            continue
        o = analyser(u, h)
        stats["lues"] += 1
        if not o or not o["titre"]:
            stats["illisibles"] += 1
            continue
        if not est_cote_divoire(o):
            stats["hors_ci"] += 1
            continue
        if not o["date_limite"] or o["date_limite"] < today:
            stats["expirees"] += 1
            continue
        offres.append(o)
    out_f.write_text(json.dumps(offres, ensure_ascii=False, indent=1))
    stats["gardees"] = len(offres)
    stats["pages_offres"] = len(urls)
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
