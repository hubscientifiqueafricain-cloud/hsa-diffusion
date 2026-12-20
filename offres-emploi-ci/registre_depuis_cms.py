#!/usr/bin/env python3
"""Reconstruit le registre anti-doublon à partir des offres présentes dans le CMS, quand le registre
partagé (/mnt/project-files/offres-emploi-ci/registre.json) n'est pas accessible.
Entrée : la réponse de wix_etat.js (fichier JSON brut, ou fichier de résultat d'outil enregistré).
Usage : registre_depuis_cms.py etat.json registre.json"""
import json, re, sys
from pathlib import Path
from commun import signature


def charger(f):
    d = json.loads(Path(f).read_text())
    if isinstance(d, list) and d and isinstance(d[0], dict) and "type" in d[0]:  # résultat d'outil enregistré
        d = json.loads(next(x["text"] for x in d if x.get("type") == "text"))
    return d


etat = charger(sys.argv[1])
reg_f = Path(sys.argv[2])
reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
for o in etat["offres"]:
    titre = re.split(r"\s+–\s+", o.get("titre") or "")[0]
    emp = o.get("employeur") or ""
    if emp == "Recruteur confidentiel":
        emp = ""
    if o.get("cle"):
        reg.setdefault(o["cle"], {"signature": signature(titre, emp), "date_limite": (o.get("fin") or "")[:10]})
reg_f.write_text(json.dumps(reg, ensure_ascii=False, indent=0))
print(len(reg), "offres au registre")
