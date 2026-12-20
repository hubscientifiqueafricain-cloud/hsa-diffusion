#!/usr/bin/env python3
"""Transforme les publications LinkedIn extraites (linkedin_extraire.js) en offres au format commun.

Usage : linkedin.py <publications.json> [<publications2.json> ...] --sortie offres.json
Chaque fichier d'entrée : liste [{urn, auteur, age, texte}] (sortie brute du script navigateur).
Seules les publications qui annoncent un poste, situé en Côte d'Ivoire, avec un moyen de candidater
(e-mail, lien ou téléphone) et sans demande d'argent sont gardées.
"""
import json, re, sys, unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from commun import (offre_vide, nettoyer, est_cote_divoire, extraire_contacts, trouver_date_limite, lire_date,
                    RE_ARNAQUE, VILLES_CI)

JOURS_SANS_LIMITE = 21  # durée d'affichage d'une offre sans date limite publiée


def normaliser(t):
    # Les « lettres grasses » Unicode (𝐑𝐞𝐜𝐫𝐮𝐭𝐞) redeviennent des lettres normales.
    t = unicodedata.normalize("NFKC", t)
    t = t.replace("\u2019", "'").replace("\u00a0", " ")
    t = re.sub(r"\n?…\s*plus\s*$", "", t.strip())
    t = re.sub(r"\n?hashtag\s*\n", " ", t)
    return t


def date_post(age, maintenant):
    m = re.match(r"(\d+)\s*(min|h|j|sem|mois)", age or "")
    if not m:
        return maintenant.date()
    n, u = int(m.group(1)), m.group(2)
    delta = {"min": timedelta(minutes=n), "h": timedelta(hours=n), "j": timedelta(days=n),
             "sem": timedelta(weeks=n), "mois": timedelta(days=30 * n)}[u]
    return (maintenant - delta).date()


EMOJI = re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200d#*]+")


def propre(s):
    s = EMOJI.sub(" ", s)
    s = re.sub(r"\s*[|–—-]\s*(abidjan|c[ôo]te d.ivoire).*$", "", s, flags=re.I)
    s = re.sub(r"\((?:h/f|f/h|h-f)\)|\bh/f\b|\bf/h\b", "", s, flags=re.I)
    s = nettoyer(s).strip(" :!.-–|,")
    return s


SIGLES = {"IT", "DG", "RH", "BTP", "SOC", "QHSE", "HSE", "DAF", "IA", "PME", "ONG", "SI", "CRM", "ERP", "UX", "UI",
          "BAD", "GIZ", "ONU", "VIH", "SIG", "TP", "L2", "L3", "N1", "N2", "PDG", "DRH", "CDD", "CDI", "SAV", "KAM"}


def casse(t):
    """Un intitulé tout en majuscules passe en minuscules (sigles conservés), première lettre en capitale."""
    lettres = [c for c in t if c.isalpha()]
    if lettres and sum(c.isupper() for c in lettres) / len(lettres) > 0.7:
        mots = [m if m.strip("()/,.-") in SIGLES else m.lower() for m in t.split(" ")]
        t = " ".join(mots)
    return t[:1].upper() + t[1:]


def lire_titre_employeur(t):
    lignes = [l.strip() for l in t.split("\n") if l.strip()]
    titre = employeur = ""
    for idx, l in enumerate(lignes[:14]):
        lc = EMOJI.sub(" ", l).strip()
        # « X recrute : » suivi d'une liste à puces de postes.
        if re.search(r"recrute(?:nt)?\b.*(?::|suivants?|postes?)\s*$", lc, re.I) and not titre:
            puces = []
            for l2 in lignes[idx + 1: idx + 12]:
                m2 = re.match(r"^\s*(?:[✅➖•▪️🔹👉\-–·]|\d+[.)])\s*(.{4,90})$", l2)
                if m2:
                    puces.append(propre(m2.group(1)))
                elif puces:
                    break
            if puces:
                titre = ", ".join(puces[:3]) + (f" et {len(puces) - 3} autre(s) poste(s)" if len(puces) > 3 else "")
                if len(puces) > 1:
                    titre = f"{len(puces)} postes : " + titre
                mm = re.match(r"^(.{2,70}?)\s+recrute", lc, re.I)
                if mm and not employeur:
                    employeur = mm.group(1)
                continue
        m = re.search(r"(?:^|\b)(?:poste|intitul[ée] du poste|profil|fonction)\s*:\s*(.{4,90})", lc, re.I)
        if m and not titre:
            titre = m.group(1)
        m = re.search(r"(?:entreprise|soci[ée]t[ée]|employeur|structure|organisation)\s*:\s*(.{2,80})", lc, re.I)
        if m and not employeur:
            employeur = m.group(1)
        m = re.search(r"^(.{2,70}?)\s+(?:recrute(?:nt)?|recherche)\b\s*(?:actuellement|pour (?:le )?compte d(?:e |')[^:,]{0,40})?\s*[:\-–]?\s*(?:(?:un|une|des)\b|un\(e\)|\d+\b)?\s*(.{0,160})$", lc, re.I)
        if m:
            emp, reste = m.group(1), m.group(2)
            if not employeur and not re.search(r"^(on|nous|je|qui|l'entreprise|une entreprise|un distributeur|notre client)\b", propre(emp), re.I):
                employeur = emp
            if not titre and len(propre(reste)) > 3:
                titre = reste
        m = re.search(r"^(?:recrutement|offre d'emploi|avis de recrutement|job|stage|nous recrutons|on recrute)\s*[:|\-–]\s*(.{4,90})$", lc, re.I)
        if m and not titre:
            titre = m.group(1)
        m = re.match(r"^\s*(?:💼|📌|🔹|👉)\s*(.{4,80})$", l)
        if m and not titre and not re.search(r":", m.group(1)):
            titre = m.group(1)
        # Première ligne du type « Intitulé (H/F) – Employeur, Ville ».
        if idx == 0 and not titre and re.search(r"\((?:h/f|f/h|f/m/x|w/m|m/f)\)", lc, re.I):
            titre = re.split(r"\s+[–|—-]\s+", lc)[0]
            if not employeur:
                parts = re.split(r"\s+[–|—-]\s+", lc)
                if len(parts) > 1:
                    employeur = parts[1].split(",")[0]
    titre = propre(re.sub(r"^(?:(?:un|une|des)\b|un\(e\)|\(e\))\s*", "", titre.strip(), flags=re.I))
    titre = propre(re.sub(r"^\(e\)\s*", "", titre, flags=re.I))
    titre = re.sub(r"\s+(?:[àa] |pour |au sein |bas[ée]e? [àa] ).*?(abidjan|c[ôo]te d'?ivoire).*$", "", titre, flags=re.I)
    titre = re.split(r"\s+pour (?:l'un|le compte|son|sa|ses|une|un)\b|,?\s+afin d|\s+au sein d|\s+dans le cadre", titre, flags=re.I)[0]
    titre = casse(titre)
    employeur = propre(employeur.split(":")[-1])
    if len(employeur.split()) > 7 or re.search(r"[;?]|^(?:garder|nous|notre|vous)\b", employeur, re.I):
        employeur = ""
    employeur = re.sub(r"^(?:allo[,!. ]*)+", "", employeur, flags=re.I).strip(" .,!")
    employeur = re.sub(r"^(?:la|le|les)\s+|^l['’]\s*(?:agence\s+)?", "", employeur, flags=re.I)
    titre = re.sub(r"^(?:son|sa|ses|leur|leurs|du|de la|des|un|une)\s+", "", titre, flags=re.I)
    titre = titre[:1].upper() + titre[1:]
    if re.search(r"^(?:recrut|offre|emploi)|[;?]", titre, re.I) or len(titre) < 5 or titre[:1].islower():
        titre = ""
    return titre[:110], employeur[:80]


def lire_lieu(t):
    m = re.search(r"(?:lieu(?: de travail| du poste)?|localisation|localit[ée]|ville|zone)\s*:\s*([^\n]{3,80})", t, re.I)
    if m:
        return nettoyer(EMOJI.sub(" ", m.group(1)))
    for v in ["Abidjan", "Yamoussoukro", "Bouaké", "San-Pédro", "Korhogo", "Daloa", "Man", "Gagnoa"]:
        if re.search(rf"\b{v}\b", t):
            return v
    if re.search(r"c[ôo]te d'?ivoire", t, re.I):
        return "Côte d'Ivoire"
    return ""


RE_NUM = re.compile(r"^\s*(?:\d{1,2}\s*[.)]|\d\ufe0f?\u20e3|\U0001F51F)\s*")


def decouper_liste(p):
    """Publication « offres du jour » numérotée -> une pseudo-publication par offre (ou [] si ce n'en est pas une)."""
    t = normaliser(p.get("texte", ""))
    lignes = t.split("\n")
    blocs, cur = [], None
    for l in lignes:
        if RE_NUM.match(l):
            if cur:
                blocs.append(cur)
            cur = [RE_NUM.sub("", l)]
        elif cur is not None:
            if not l.strip() and len(cur) > 2:
                blocs.append(cur); cur = None
            elif l.strip():
                cur.append(l)
    if cur:
        blocs.append(cur)
    blocs = [b for b in blocs if re.search(r"https?://|@", "\n".join(b)) and len(b) >= 2]
    if len(blocs) < 3:
        return []
    out = []
    for i, b in enumerate(blocs):
        l0 = propre(b[0])
        lettres = [c for c in l0 if c.isalpha()]
        maj = lettres and sum(c.isupper() for c in lettres) / len(lettres) > 0.7
        if maj and len(b) > 1 and not re.match(r"^\s*(?:📍|⏳|🔗|lieu|date)", b[1], re.I):
            emp, titre = l0, propre(b[1])
        else:
            emp, titre = "", l0
        reste = [x for x in b[1:] if propre(x) != titre]
        texte = "\n".join([f"Poste : {titre}", f"Entreprise : {emp}" if emp else ""] + reste)
        texte = texte.replace("⏳", "Date limite :").replace("Date limite : Date limite", "Date limite")
        out.append({"urn": p.get("urn", ""), "auteur": p.get("auteur", ""), "age": p.get("age", ""),
                    "texte": texte, "sous": i + 1, "liste": True})
    return out


def analyser(p, maintenant):
    t = normaliser(p.get("texte", ""))
    court = p.get("liste")
    if (len(t) < 120 and not court) or not re.search(r"recrut|offre d'emploi|poste|stage|candidat|cv\b|hiring", t, re.I):
        return None, "pas une offre"
    if RE_ARNAQUE.search(t):
        return None, "demande d'argent"
    if re.search(r"vous recrutez \?|et si vous|nos services|webinaire|formation certifiante|inscrivez-vous", t[:400], re.I):
        return None, "publicité, pas une offre"
    if re.search(r"(?:je suis|actuellement) (?:[àa] la recherche|en recherche|disponible)|[àa] l.[ée]coute (?:d.une|de nouvelles) opportunit|open to work|nouvelle opportunit[ée] professionnelle|souffrance|t[ée]moignage", t[:600], re.I):
        return None, "chercheur d'emploi ou opinion, pas une offre"
    titre, employeur = lire_titre_employeur(t)
    lieu_force = ""
    m = re.match(r"^(.{4,90}?)\s+[–—]\s+(.{2,60}?)\s*\(([^)]{3,40})\)\s*$", titre or "")
    if m:
        titre, employeur, lieu_force = m.group(1), employeur or m.group(2), m.group(3)
        titre = re.sub(r"\s+[–—]\s+.*$", "", titre)
    m = re.match(r"^(.{4,90}?)\s+—\s+(.{2,60})$", titre or "")
    if m:
        titre, employeur = m.group(1), employeur or m.group(2)
    titre = re.sub(r"\s*\((?:[^)]*(?:abidjan|cocody|abobo|yopougon|plateau|marcory|bouak|yamoussoukro|san-?p))[^)]*\)", "", titre or "", flags=re.I).strip()
    employeur = re.sub(r"\s+(?:renforce|recrute|recherche|lance|ouvre)\b.*$|OFFRE.*$", "", employeur or "").strip(" ,")
    employeur = re.sub(r",\s*(?:[^,]*(?:abidjan|abobo|cocody|yopougon|plateau|marcory|c[ôo]te d.ivoire)).*$", "", employeur, flags=re.I)
    if titre and re.search(r"^(?:d[èe]s que|cv\b|faites|pour |sa page|bac\s*\+|\d+\.\s|[àa] la recherche|plusieurs profils?$|zone\b|si |nous |je |vous |d['’]|quand |hauts? dirigeants?)|@|https?://", titre, re.I):
        titre = ""
    if titre and employeur and titre.lower() == employeur.lower():
        titre = ""
    if titre and re.match(r"^\d+ postes : .*(zone|abidjan|bassam)", titre, re.I):
        titre = ""
    if not titre:
        return None, "intitulé introuvable"
    urn = p.get("urn") or ""
    ident = urn.split(":")[-1] if urn else re.sub(r"\W", "", (p.get("auteur", "") + titre))[:40]
    if p.get("sous"):
        ident += f"-{p['sous']}"
    o = offre_vide("linkedin", ident)
    o["titre"] = titre[0].upper() + titre[1:]
    o["employeur"] = employeur or ""
    o["employeur_masque"] = not employeur
    o["relais"] = p.get("auteur", "")
    o["lieu"] = lieu_force or lire_lieu(t)
    o["texte"] = t
    o["contrat"] = "Stage" if re.search(r"\bstage|stagiaire", titre, re.I) else ""
    m = re.search(r"(?:niveau|dipl[ôo]me|formation)\s*:?\s*(bac\s*\+\s*\d|bts|dut|licence|master|bac\b)", t, re.I)
    o["niveau"] = nettoyer(m.group(1)).upper().replace(" ", "") if m else ""
    dp = date_post(p.get("age", ""), maintenant)
    # Un relais LinkedIn cite parfois la date de l'offre d'origine (« Publiée le : 18 décembre ») :
    # on garde la plus ancienne, pour que l'en-tête de la fiche et le texte disent la même chose.
    mo = re.search(r"publi[ée]e? le\s*:?\s*([^\n]{4,30})", t, re.I)
    if mo:
        d_orig = lire_date(mo.group(1), dp)
        if d_orig and d_orig < dp and dp - d_orig <= timedelta(days=30):
            dp = d_orig
    o["date_publication"] = dp.isoformat()
    dl = trouver_date_limite(t, dp)
    if not dl:
        dl = (dp + timedelta(days=JOURS_SANS_LIMITE)).isoformat()
        o["limite_estimee"] = True
    o["date_limite"] = dl
    o["lien_source"] = f"https://www.linkedin.com/feed/update/{urn}/" if urn else ""
    o.update(extraire_contacts(t))
    # Les liens de services de CV ou de « communauté » des relais ne sont pas des liens de candidature.
    o["liens"] = [u for u in o["liens"] if not re.search(
        r"(?:cv|communaut|whatsapp\.com/channel|chat\.whatsapp)", t[max(0, t.find(u) - 80):t.find(u)], re.I)]
    if not (o["emails"] or o["liens"] or o["telephones"]):
        return None, "aucun moyen de candidater"
    if not o["lien_source"]:
        return None, "lien de la publication introuvable"
    if not est_cote_divoire(o):
        return None, "hors Côte d'Ivoire"
    return o, ""


def charger(f):
    """Lit soit une liste JSON de publications, soit un fichier de résultat d'outil du navigateur
    ([{type, text}, ...] dont l'un des textes contient la chaîne JSON {"n":..,"posts":[...]})."""
    d = json.loads(Path(f).read_text())
    if isinstance(d, list) and d and isinstance(d[0], dict) and "text" in d[0]:
        for bloc in d:
            t = bloc.get("text", "")
            i = t.find('"{')
            if i < 0:
                continue
            try:
                val, _ = json.JSONDecoder().raw_decode(t[i:])
                val = json.loads(val)
            except (json.JSONDecodeError, TypeError):
                continue
            if isinstance(val, dict) and "posts" in val:
                return val["posts"]
        return []
    if isinstance(d, dict):
        d = d.get("posts", [])
    return d


def main():
    args = sys.argv[1:]
    sortie = Path(args[args.index("--sortie") + 1])
    entrees = [a for i, a in enumerate(args) if a != "--sortie" and (i == 0 or args[i - 1] != "--sortie")]
    maintenant = datetime.now(timezone.utc)
    vus, offres, rejets = set(), [], {}
    for f in entrees:
        for p in charger(f):
            k = p.get("urn") or p.get("texte", "")[:200]
            if k in vus:
                continue
            vus.add(k)
            for q in (decouper_liste(p) or [p]):
                o, raison = analyser(q, maintenant)
                if o:
                    offres.append(o)
                else:
                    rejets[raison] = rejets.get(raison, 0) + 1
    sortie.write_text(json.dumps(offres, ensure_ascii=False, indent=1))
    print(json.dumps({"publications": len(vus), "gardees": len(offres), "rejets": rejets}, ensure_ascii=False))


if __name__ == "__main__":
    main()
