#!/usr/bin/env python3
"""Fusionne les offres collectées, applique le périmètre et l'anti-doublon, et fabrique les fiches CMS
de la collection Wix « Ajout opportunité » (id Ajouterunepublication), page Emploi.

Usage : fiches.py --registre registre.json --visuels visuels-wix.json --sortie lot.json [--max 400] offres1.json offres2.json ...
- registre.json : {cle: {...}} des offres déjà publiées (et signatures) ; lu seulement ici.
- visuels-wix.json : {famille: "wix:image://v1/..."} (ids Wix des visuels par famille).
Écrit le lot (liste de {cle, signature, date_limite, data}) et un rapport des rejets à côté.
"""
import html as _html, json, re, sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from commun import dans_perimetre, signature, aujourdhui, nettoyer, RE_ARNAQUE
from secteurs import famille


class html:
    @staticmethod
    def escape(s):
        return _html.escape(s, quote=False).replace('"', '&quot;')

SITE = "https://www.hubscientifiqueafricain.com"
SIGNATURE_HSA = "HSA, le réseau social scientifique n°1 dédié à la valorisation des résultats de la recherche"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def date_fr(iso):
    d = date.fromisoformat(iso)
    return f"{d.day}{'er' if d.day == 1 else ''} {MOIS[d.month - 1]} {d.year}"


def coupe(s, n):
    s = nettoyer(s)
    if len(s) <= n:
        return s
    return s[: n - 1].rsplit(" ", 1)[0].rstrip(",;:–-") + "…"


def ville(o):
    l = o.get("lieu") or ""
    for v in ["Abidjan", "Yamoussoukro", "Bouaké", "San-Pédro", "San Pedro", "Korhogo", "Daloa", "Man", "Gagnoa",
              "Abengourou", "Grand-Bassam", "Bassam", "Bingerville", "Anyama", "Divo", "Soubré", "Odienné", "Séguéla",
              "Bondoukou", "Agboville", "Dabou", "Aboisso", "Alépé", "Adzopé", "Sassandra", "Ferkessédougou"]:
        if re.search(rf"\b{v}\b", l, re.I):
            return {"San Pedro": "San-Pédro", "Bassam": "Grand-Bassam"}.get(v, v)
    if re.search(r"cocody|plateau|marcory|yopougon|treichville|koumassi|abobo|adjam|riviera|zone 4|port-bou|angr|vridi|deux plateaux", l, re.I):
        return "Abidjan"
    if re.search(r"int[ée]rieur", l, re.I):
        return "Intérieur du pays"
    return "Côte d'Ivoire"


def paragraphes(texte):
    """Texte brut de l'offre -> HTML simple (titres de rubrique en gras, puces conservées)."""
    out = []
    for l in texte.split("\n"):
        l = l.strip()
        if not l or re.match(r"^#\w", l) or re.search(r"hashtag|^…\s*plus$", l, re.I):
            continue
        l = re.sub(r"(?:^|\s)#[\wÀ-ÿ]+", "", l).strip()
        if not l:
            continue
        e = html.escape(l)
        e = re.sub(r"(https?://[^\s<]+)", r'<a href="\1" target="_blank" rel="noopener nofollow">\1</a>', e)
        e = re.sub(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})", r'<a href="mailto:\1">\1</a>', e)
        if len(l) < 60 and (l.isupper() or l.endswith(":")) and not l.startswith(("-", "•", "·")):
            out.append(f"<p><strong>{e}</strong></p>")
        else:
            out.append(f"<p>{e}</p>")
    return "\n".join(out[:120])


def fiche(o, visuels):
    fam_cle, fam_lib = famille(o.get("secteur", ""), o["titre"])
    emp = o["employeur"] or "Recruteur confidentiel"
    v = ville(o)
    stage = bool(re.search(r"\bstage|stagiaire", o["titre"], re.I)) or o.get("contrat") == "Stage"
    type_ = "Stage" if stage else "Offre d'emploi"
    titre_court = coupe(o["titre"], 90)
    titre = f"{titre_court} – {emp}" if o["employeur"] else f"{titre_court} – {v}"
    limite = o["date_limite"]
    lim_txt = date_fr(limite)
    src = "EduCarrière" if o["source"] == "educarriere" else "LinkedIn"
    breve = coupe(f"{emp} recrute : {titre_court}, à {v}. " +
                  (f"Candidature jusqu'au {lim_txt}." if not o["limite_estimee"] else "Postulez rapidement."), 200)
    # Comment postuler
    post = []
    for e in o["emails"]:
        post.append(f'<li><p>Par e-mail : <a href="mailto:{html.escape(e)}">{html.escape(e)}</a></p></li>')
    for u in o["liens"]:
        post.append(f'<li><p>En ligne : <a href="{html.escape(u)}" target="_blank" rel="noopener nofollow">{html.escape(u)}</a></p></li>')
    for t in o["telephones"]:
        post.append(f"<li><p>Par téléphone ou WhatsApp : {html.escape(t)}</p></li>")
    fiche_html = [
        "<p><strong>📋 Fiche du poste</strong></p>",
        f"<p><strong>🏢 Employeur :</strong> {html.escape(emp)}</p>",
        f"<p><strong>💼 Poste :</strong> {html.escape(o['titre'])}</p>",
        f"<p><strong>📍 Lieu :</strong> {html.escape(o.get('lieu') or v)}</p>",
        f"<p><strong>🗂️ Secteur :</strong> {html.escape(o.get('secteur') or fam_lib)}</p>",
    ]
    if o.get("niveau"):
        fiche_html.append(f"<p><strong>🎓 Niveau demandé :</strong> {html.escape(o['niveau'])}</p>")
    fiche_html += [
        f"<p><strong>📄 Type :</strong> {type_}</p>",
        f"<p><strong>🗓️ Publiée le :</strong> {date_fr(o['date_publication'])}</p>",
        (f"<p><strong>⛔ Date limite :</strong> {lim_txt}</p>" if not o["limite_estimee"] else
         f"<p><strong>⛔ Date limite :</strong> non précisée par le recruteur (offre affichée jusqu'au {lim_txt})</p>"),
        "<p><br></p>", "<p><strong>📝 L'offre</strong></p>", paragraphes(o["texte"]), "<p><br></p>",
        "<p><strong>🚀 Comment postuler ?</strong></p>",
        "<ul>" + "".join(post) + "</ul>" if post else "<p>Suivez les instructions de l'offre ci-dessus.</p>",
        "<p><br></p>",
        f'<p><strong>Source :</strong> offre publiée sur <a href="{html.escape(o["lien_source"])}" target="_blank" rel="noopener">{src}</a>'
        + (f" (relayée par {html.escape(o['relais'])})" if o.get("relais") and o["source"] == "linkedin" else "") + ".</p>",
        "<p><strong>⚠️ Attention :</strong> un recrutement ne doit jamais être payant. Ne versez jamais d'argent "
        "(frais de dossier, de formation ou de visite médicale) à un recruteur. Signalez toute demande suspecte à HSA.</p>",
        "<p><br></p>",
        f"<p><strong>{SIGNATURE_HSA}.</strong></p>",
        f'<p>👉 <a href="{SITE}">Rejoins HSA</a> : opportunités, réseau et visibilité pour les talents africains.</p>',
    ]
    seo_titre = coupe(f"{titre_court} – {emp if o['employeur'] else v}", 62)
    seo_desc = coupe(f"Emploi {v} : {emp} recrute {titre_court}. "
                     + (f"Date limite : {lim_txt}. " if not o["limite_estimee"] else "")
                     + "Détails et candidature sur HSA.", 155)
    contact = " – ".join(o["emails"][:1] + o["telephones"][:1]) or (o["liens"][0] if o["liens"] else "")
    img = visuels.get(fam_cle) or visuels.get("autres")
    data = {
        "title_fld": titre[:200],
        "titreDeLopportunit": titre[:200],
        "nomDeLinstitution": emp[:120],
        "nouveauChamp2": fam_lib,  # le filtre « Type » de la page devient un filtre par secteur
        "dateDeDbut": {"$date": o["date_publication"] + "T00:00:00Z"},
        "dateDeFin": {"$date": limite + "T23:59:59Z"},
        "brveDescription": breve,
        "description_fld": "\n".join(fiche_html),
        "contact": contact[:200],
        "prix": "Gratuit",
        "seoTitre": seo_titre,
        "seoDescription": seo_desc,
        "secteur": fam_lib,
        "ville": v,
        "niveau": o.get("niveau") or "",
        "sourceOffre": o["lien_source"],
        "cleSource": o["cle"],
        "image_fld": img,
        "logo": img,
    }
    if o["emails"]:
        data["nouveauChamp1"] = o["emails"][0]
    # Données structurées Google for Jobs (l'URL de la page est ajoutée après l'insertion).
    jp = {
        "@context": "https://schema.org", "@type": "JobPosting",
        "title": o["titre"][:150],
        # Wix vide tout le bloc JSON-LD s'il contient une balise : description en texte brut.
        "description": re.sub(r"\s+", " ", breve + " " + re.sub(r"[<>]", " ", o["texte"]))[:4000].strip(),
        "datePosted": o["date_publication"], "validThrough": limite + "T23:59:59+00:00",
        "employmentType": "INTERN" if stage else "FULL_TIME",
        "hiringOrganization": {"@type": "Organization", "name": emp},
        "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": v if v not in ("Côte d'Ivoire", "Intérieur du pays") else "Abidjan", "addressCountry": "CI"}},
        "industry": fam_lib, "directApply": False,
    }
    data["seoJsonLd"] = json.dumps(jp, ensure_ascii=False)
    return data, fam_cle


def main():
    a = sys.argv[1:]
    def opt(n, d=None):
        if n in a:
            i = a.index(n); v = a[i + 1]; del a[i:i + 2]; return v
        return d
    reg_f, vis_f, out_f = Path(opt("--registre")), Path(opt("--visuels")), Path(opt("--sortie"))
    maxi = int(opt("--max", "400"))
    reg = json.loads(reg_f.read_text()) if reg_f.exists() else {}
    visuels = json.loads(vis_f.read_text())
    sigs = {v.get("signature") for v in reg.values() if isinstance(v, dict)}
    today = aujourdhui()
    # Une offre qui expire aujourd'hui ou demain n'est plus utile au lecteur : on la saute.
    from datetime import timedelta
    demain2 = (date.fromisoformat(today) + timedelta(days=2)).isoformat()
    lot, rejets, vues = [], {}, set()
    offres = []
    for f in a:
        offres += json.loads(Path(f).read_text())
    # EduCarrière d'abord (offre complète et vérifiée), puis LinkedIn.
    offres.sort(key=lambda o: (o["source"] != "educarriere", o.get("date_limite", "")))
    def rej(r): rejets[r] = rejets.get(r, 0) + 1
    for o in offres:
        if o["cle"] in reg or o["cle"] in vues:
            rej("déjà publiée"); continue
        ok, r = dans_perimetre(o)
        if not ok:
            rej(r); continue
        if RE_ARNAQUE.search(o.get("texte", "")):
            rej("demande d'argent"); continue
        if not o.get("date_limite") or o["date_limite"] < demain2:
            rej("date limite passée"); continue
        if not o.get("lien_source"):
            rej("source introuvable"); continue
        sig = signature(o["titre"], o["employeur"])
        if sig in sigs:
            rej("doublon d'une offre déjà publiée"); continue
        sigs.add(sig); vues.add(o["cle"])
        data, fam = fiche(o, visuels)
        lot.append({"cle": o["cle"], "signature": sig, "date_limite": o["date_limite"], "famille": fam, "data": data})
        if len(lot) >= maxi:
            break
    out_f.write_text(json.dumps(lot, ensure_ascii=False))
    rapport = {"fiches": len(lot), "rejets": rejets,
               "par_source": {s: sum(1 for x in lot if x["cle"].startswith(s)) for s in ("educarriere", "linkedin")},
               "par_famille": {}}
    for x in lot:
        rapport["par_famille"][x["famille"]] = rapport["par_famille"].get(x["famille"], 0) + 1
    out_f.with_suffix(".rapport.json").write_text(json.dumps(rapport, ensure_ascii=False, indent=1))
    print(json.dumps(rapport, ensure_ascii=False))


if __name__ == "__main__":
    main()
