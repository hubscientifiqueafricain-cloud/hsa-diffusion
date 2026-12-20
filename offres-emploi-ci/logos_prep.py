#!/usr/bin/env python3
"""Prépare les vignettes logo des employeurs qui n'en ont pas encore dans logos-wix.json.

Usage : logos_prep.py logos-wix.json dossier_travail offres1.json [offres2.json ...] [--logos-ec ec-logos.json]
- Télécharge le logo officiel quand la source en donne un (champ logo_url, EduCarrière) ;
  sinon la vignette portera le nom de l'entreprise en toutes lettres (jamais de faux logo).
- Écrit dossier_travail/entrees.json pour logos.js, puis : node logos.js entrees.json dossier_travail/vignettes
- Les recruteurs anonymes (« Recruteur confidentiel », « Un cabinet… ») gardent le visuel de leur secteur.
"""
import json, re, sys, time
from pathlib import Path
import requests

sys.path.insert(0, str(Path(__file__).parent))
from commun import dans_perimetre
from fiches import cle_employeur

UA = {"User-Agent": "Mozilla/5.0 (compatible; HSA-veille-emploi/1.0)"}
RE_ANONYME = re.compile(r"^(?:recruteur confidentiel|un cabinet|une entreprise|une soci[ée]t[ée]|un groupe|une ong|cabinet de recrutement$|educarri)", re.I)


def main():
    a = sys.argv[1:]
    ec_logos = {}
    if "--logos-ec" in a:
        i = a.index("--logos-ec"); ec_logos = json.loads(Path(a[i + 1]).read_text()); del a[i:i + 2]
    logos_f, travail, fichiers = Path(a[0]), Path(a[1]), a[2:]
    deja = json.loads(logos_f.read_text()) if logos_f.exists() else {}
    (travail / "brut").mkdir(parents=True, exist_ok=True)
    besoin = {}
    for f in fichiers:
        for o in json.loads(Path(f).read_text()):
            nom = (o.get("employeur") or "").replace("\\'", "'").strip()
            if not nom or RE_ANONYME.match(nom) or not dans_perimetre(o)[0]:
                continue
            cle = cle_employeur(nom)
            if not cle or cle in deja:
                continue
            url = o.get("logo_url") or (ec_logos.get(cle) or {}).get("logo_url") or ""
            if cle not in besoin or (url and not besoin[cle]["url"]):
                besoin[cle] = {"nom": nom, "url": url}
    entrees, s = [], requests.Session()
    for cle, b in sorted(besoin.items()):
        fichier = None
        if b["url"]:
            try:
                r = s.get(b["url"], headers=UA, timeout=(10, 30))
                ext = Path(b["url"].split("?")[0]).suffix.lower() or ".png"
                if r.status_code == 200 and r.headers.get("content-type", "").startswith("image/") and len(r.content) > 300:
                    fichier = str(travail / "brut" / (cle + ext))
                    Path(fichier).write_bytes(r.content)
            except requests.RequestException:
                pass
            time.sleep(0.5)
        entrees.append({"cle": cle, "nom": b["nom"], "fichier_logo": fichier})
    (travail / "entrees.json").write_text(json.dumps(entrees, ensure_ascii=False))
    print(f"{len(entrees)} vignettes à faire, dont {sum(1 for e in entrees if e['fichier_logo'])} avec logo officiel")


if __name__ == "__main__":
    main()
