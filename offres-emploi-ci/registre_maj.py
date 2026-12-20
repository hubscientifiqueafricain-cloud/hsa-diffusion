#!/usr/bin/env python3
"""Ajoute au registre les offres d'un lot publié (clé -> signature, date limite, date de publication).
Usage : registre_maj.py registre.json lot.json"""
import json, sys
from pathlib import Path
from commun import aujourdhui

reg_f, lot_f = Path(sys.argv[1]), Path(sys.argv[2])
reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
for x in json.loads(lot_f.read_text()):
    reg[x["cle"]] = {"signature": x["signature"], "date_limite": x["date_limite"], "publiee_le": aujourdhui()}
# On oublie les offres expirées depuis plus de 60 jours pour garder le registre léger.
from datetime import date, timedelta
seuil = (date.fromisoformat(aujourdhui()) - timedelta(days=60)).isoformat()
reg = {k: v for k, v in reg.items() if v.get("date_limite", "9999") >= seuil}
reg_f.write_text(json.dumps(reg, ensure_ascii=False, indent=0))
print(len(reg), "offres au registre")
