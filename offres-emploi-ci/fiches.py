#!/usr/bin/env python3
"""Fusionne les offres collectées, applique le périmètre et l'anti-doublon, et fabrique les fiches CMS
de la collection Wix « Ajout opportunité » (id Ajouterunepublication), page Emploi.

Usage : fiches.py --registre registre.json --visuels visuels-wix.json [--logos logos-wix.json] --sortie lot.json [--max 400] offres1.json offres2.json ...
- registre.json : {cle: {...}} des offres déjà publiées (et signatures) ; lu seulement ici.
- visuels-wix.json : {famille: "wix:image://v1/..."} (ids Wix des visuels par famille).
- logos-wix.json : {cle_employeur(nom): "wix:image://v1/..."} (logos des entreprises importés dans Wix).
Écrit le lot (liste de {cle, signature, date_limite, data}) et un rapport des rejets à côté.
"""
import html as _html, json, re, sys
from urllib.parse import urlparse
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from commun import dans_perimetre, signature, aujourdhui, nettoyer, RE_ARNAQUE, type_contrat, sans_accents
from secteurs import famille


class html:
    @staticmethod
    def escape(s):
        return _html.escape(s, quote=False).replace('"', '&quot;')

SITE = "https://www.hubscientifiqueafricain.com"
SIGNATURE_HSA = "HSA, le réseau social scientifique n°1 dédié à la valorisation des résultats de la recherche"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]



# Liens qui ne permettent pas de postuler : pages de relais, réseaux sociaux à connexion obligatoire,
# formulaires qui exigent un compte, serveurs injoignables.
RE_LIEN_INUTILE = re.compile(r"hubscientifique|educarriere|linkedin\.com|facebook|forms\.gle|192\.99\.63\.95", re.I)
SITES_OFFICIELS = ("careers.un.org", "www.academictransfer.com", "www.jobs.ac.uk")



def sans_markdown(h):
    """Convertit le Markdown brut laissé dans les annonces (**gras**, ### titres, puces * + -) en HTML
    et retire les émojis perdus à l'import (« ???? »)."""
    h = re.sub(r"\*\*([^*<]+?)\*\*", r"<strong>\1</strong>", h).replace("**", "")
    h = re.sub(r"(<p[^>]*>)\s*(<strong>)?\s*#{1,6}\s+", r"\1<strong>", h)
    h = re.sub(r"<strong>([^<]*)</strong>([^<]*)</strong>", r"<strong>\1\2</strong>", h)
    h = re.sub(r"(<p[^>]*>)\s*(<strong>)?\s*[*+]\s+", lambda m: m.group(1) + "• " + (m.group(2) or ""), h)
    h = re.sub(r"(<p[^>]*>)\s*-\s+", r"\1• ", h)
    h = re.sub(r"\?{2,}\s*", "", h)
    h = re.sub(r"(\d)\?(\s)", r"\1e\2", h)
    h = re.sub(r"<strong><strong>(.*?)</strong></strong>", r"<strong>\1</strong>", h)
    return re.sub(r"<p><strong>((?:(?!</strong>).)*)</p>", r"<p><strong>\1</strong></p>", h)

def format_tel(t):
    """Numéro ivoirien local (10 chiffres) -> « +225 XX XX XX XX XX » ; sinon numéro nettoyé."""
    t = re.sub(r"\s*\([^)]*\)\s*$", "", t).strip()
    d = re.sub(r"\D", "", t)
    if not t.startswith("+"):
        if re.fullmatch(r"225\d{10}", d):
            d = d[3:]
        if re.fullmatch(r"0\d{9}", d):
            return "+225 " + " ".join(re.findall(r"\d\d", d))
    return t


def lien_candidature(o):
    """Lien du bouton « Postuler » : le site de candidature officiel s'il existe, sinon l'e-mail
    de candidature (mailto:), sinon la page source de l'offre (qui a son propre bouton Postuler)."""
    src = o["lien_source"]
    dom = urlparse(src).hostname or ""
    if dom in SITES_OFFICIELS:
        return src
    liens = [u for u in o["liens"] if u.startswith("http") and u != src and not RE_LIEN_INUTILE.search(u)]
    if dom != "www.linkedin.com" and liens:
        return liens[0]
    if dom == "www.linkedin.com" and o["liens"] and o["liens"][0].startswith("http") and not o["emails"]:
        return o["liens"][0]
    if o["emails"]:
        return "mailto:" + o["emails"][0]
    return src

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


# Drapeau rond du pays (petit cercle à droite de la date limite sur la carte Emploi).
DRAPEAUX = json.loads((Path(__file__).parent / "drapeaux-wix.json").read_text(encoding="utf-8"))
PAYS_MOTS = [
    ("ch", r"suisse|gen[èe]ve|berne|zurich|lausanne"), ("at", r"autriche|vienne"),
    ("nl", r"pays-bas|la haye|delft|eindhoven|groningue|wageningen|amsterdam|utrecht|nim[èe]gue|rotterdam|leyde"),
    ("et", r"[ée]thiopie|addis"), ("ke", r"kenya|nairobi"), ("fr", r"france|paris|lyon|marseille"),
    ("gb", r"royaume-uni|londres|cambridge|glasgow|southampton|[ée]dimbourg|leeds|coventry|manchester|oxford"),
    ("nz", r"nouvelle-z[ée]lande|christchurch"), ("ug", r"ouganda|entebbe|kampala"),
    ("cd", r"rd congo|kinshasa|goma|beni"), ("zm", r"zambie|lusaka"), ("ga", r"gabon|libreville"),
    ("za", r"afrique du sud|pretoria|johannesburg"), ("be", r"belgique|bruxelles"), ("eg", r"[ée]gypte|caire"),
    ("us", r"[ée]tats-unis|new york|washington"), ("gm", r"gambie|banjul"), ("lb", r"liban|beyrouth|naqoura"),
    ("sd", r"soudan(?! du sud)|abyei|khartoum"), ("cl", r"chili|santiago"), ("th", r"tha[iï]lande|bangkok"),
    ("jo", r"jordanie|amman"), ("it", r"italie|rome|brindisi|turin|florence"), ("tr", r"turquie|istanbul|ankara"),
    ("co", r"colombie|bogota"), ("ve", r"venezuela|caracas"), ("de", r"allemagne|bonn|berlin|munich|hambourg"),
    ("es", r"espagne|madrid|valence|barcelone"), ("af", r"afghanistan|kaboul"), ("kr", r"cor[ée]e du sud|s[ée]oul|incheon"),
    ("sy", r"syrie|damas"), ("xk", r"kosovo|pristina"), ("bs", r"bahamas|nassau"), ("mx", r"mexique|mexico"),
    ("pe", r"p[ée]rou|lima"), ("dk", r"danemark|copenhague"), ("pa", r"panama"), ("br", r"br[ée]sil|brasilia"),
    ("bt", r"bhoutan|thimphou"), ("id", r"indon[ée]sie|jakarta"), ("al", r"albanie|tirana"),
    ("sv", r"salvador"), ("ge", r"g[ée]orgie|tbilissi"),
    ("cn", r"chine|p[ée]kin|beijing|shanghai"), ("iq", r"irak|bagdad|erbil"), ("cf", r"centrafrique|bangui"),
]


def pays_drapeau(v):
    """(pays, drapeau wix) d'après la ville affichée ; Côte d'Ivoire par défaut."""
    for code, motif in PAYS_MOTS:
        if re.search(rf"(?<![\w-])(?:{motif})(?![\w-])", v or "", re.I) and code in DRAPEAUX:
            return DRAPEAUX[code]["pays"], DRAPEAUX[code]["drapeau"]
    return DRAPEAUX["ci"]["pays"], DRAPEAUX["ci"]["drapeau"]


J = '<p style="text-align: justify;">'
ESPACE = "<p><br></p>"
# Rubriques usuelles d'une offre : chacune devient un intertitre précédé d'un espace.
RE_RUBRIQUE = re.compile(
    r"^(?:\W{0,3}\s*)(?:vos |les |nos |principales? |\d+[.)]\s*)?(?:missions?|responsabilit|t[aâ]ches|activit[ée]s|attributions|r[ôo]le|"
    r"profil|qualifications?|comp[ée]tences|exigences|crit[èe]res|conditions|avantages|r[ée]mun[ée]ration|ce que nous offrons|"
    r"dossiers?|pi[èe]ces|candidature|modalit[ée]s|comment postuler|qui sommes|[àa] propos|about|pr[ée]sentation|contexte|"
    r"description du poste|poste|objectifs?|formation|exp[ée]riences?|savoir|aptitudes|lieu|date limite|nous recherchons|"
    r"requirements|responsibilities|qualifications|how to apply|what we offer)", re.I)


def _lien(e):
    e = re.sub(r"(https?://[^\s<]+)", r'<a href="\1" target="_blank" rel="noopener nofollow">\1</a>', e)
    return re.sub(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})", r'<a href="mailto:\1">\1</a>', e)


def est_rubrique(l):
    if len(l) >= 70 or l.startswith(("-", "•", "·", "*")):
        return False
    lettres = re.sub(r"[^A-Za-zÀ-ÿ]", "", l)
    # « Lieu : Abidjan » est une information, pas un intertitre.
    if re.search(r"\s:\s*\S", l) and not lettres.isupper():
        return False
    return (len(lettres) >= 4 and lettres.isupper()) or l.endswith(":") or bool(RE_RUBRIQUE.match(l) and len(l) < 45)


def paragraphes(texte):
    """Texte brut de l'offre -> HTML en rubriques espacées (intertitres en gras, paragraphes justifiés)."""
    out = []
    for l in texte.split("\n"):
        l = l.strip()
        if not l or re.match(r"^#\w", l) or re.search(r"hashtag|^…\s*plus$", l, re.I):
            continue
        l = re.sub(r"(?:^|\s)#[\wÀ-ÿ]+", "", l).strip()
        if not l:
            continue
        e = _lien(html.escape(l))
        if est_rubrique(l):
            if out and out[-1] != ESPACE:
                out.append(ESPACE)
            titre = l.rstrip(" :")
            out.append(f"<p><strong>{_lien(html.escape(titre))}</strong></p>")
        else:
            out.append(f"{J}{e}</p>")
    return "\n".join(out[:140])


def cle_employeur(nom):
    """Nom d'employeur normalisé, pour retrouver son logo d'une source à l'autre."""
    n = sans_accents(nom or "").lower()
    n = re.sub(r"\b(?:groupe|group|sa|sarl|sas|ci|cote d'ivoire|côte d'ivoire|plc|ltd)\b", " ", n)
    return re.sub(r"[^a-z0-9]+", "", n)


LOGO_RC = ("wix:image://v1/3126f7_ed7371efb82646b8ac085a4fa1e9f650~mv2.jpg/"
           "emploi-logo-recruteur-confidentiel.jpg#originWidth=600&originHeight=600")
RE_CONFIDENTIEL = re.compile(r"^(?:|recruteur confidentiel|confidentiel|anonyme|un cabinet(?: de [a-z ]+)?|"
                             r"une entreprise(?: [a-z ]+)?|une (?:soci[eé]t[eé]|structure|ong|organisation)(?: [a-z ]+)?|"
                             r"cabinet de recrutement|client confidentiel|entreprise|l[\'’]entreprise)$", re.I)


def confidentiel(employeur):
    """Vrai si le recruteur ne se nomme pas (offre confidentielle ou nom inconnu)."""
    return bool(RE_CONFIDENTIEL.match(sans_accents((employeur or "").strip()).lower()))


MOTS_NON_NOMS = re.compile(r"^(?:contexte|avis|notre|nous|elle|il|on|abidjan|docteur|soci[eé]t[eé]|entreprise|l[’']entreprise|direction|"
                           r"cabinet|vtc|qhse|une?|dans|pour|afin|important|urgent|offre|poste|livreur|qui|recrutement|profil|logistics|a la|march[eé])\b", re.I)
RE_NOM_RECRUTE = re.compile(r"((?:[A-Z0-9][\w&'’\-\.]*\s+){0,5}?[A-Z0-9][\w&'’\-\.]*)\s+(?:recrute|RECRUTE|recherche|RECHERCHE)\b")


def employeur_dans_texte(texte):
    """Nom de l'entreprise quand le texte d'une annonce sans employeur dit « X recrute »."""
    for m in RE_NOM_RECRUTE.finditer((texte or "")[:500]):
        nom = re.sub(r"\s+", " ", m.group(1)).strip(" .-")
        nom = re.sub(r"^\d+\.\s*", "", nom)
        nom = re.sub(r"^(?:la soci[eé]t[eé]|l[’']entreprise|le cabinet|la structure|le groupe)\s+", "", nom, flags=re.I)
        if len(nom) < 3 or MOTS_NON_NOMS.match(nom):
            continue
        return nom
    return ""


def fiche(o, visuels, logos=None):
    fam_cle, fam_lib = famille(o.get("secteur", ""), o["titre"])
    o["employeur"] = (o["employeur"] or "").replace("\\'", "'")  # EduCarrière échappe parfois l'apostrophe
    o["titre"] = o["titre"].replace("\\'", "'")
    # Habillage du titre : « Un (e) (01) Chef… », « 02 comptables » → « Chef… », « Comptables » ; fautes de frappe courantes.
    t = re.sub(r"^\s*(?:un\s*\(e\)\s*|une?\s*\(?e?\)?\s+(?=\())?(?:\(\s*0?\d+\s*\)\s*|0\d\s+)?", "", o["titre"], flags=re.I).strip()
    for faux, juste in (("SOUTENANNCE", "SOUTENANCE"), ("MAMAGER", "MANAGER"), ("INDISTRUEL", "INDUSTRIEL"),
                        ("TELECONSEILLE ", "TÉLÉCONSEILLER "), ("BUSNESS", "BUSINESS")):
        t = re.sub(re.escape(faux), juste, t + " ", flags=re.I).strip()
    t = re.sub(r"^TELECONSEILLE$", "TÉLÉCONSEILLER", t, flags=re.I)
    if t:
        o["titre"] = t[0].upper() + t[1:]
    if re.match(r"educarri", o["employeur"] or "", re.I):
        # Offre déposée sur EduCarrière sans nom d'employeur. Si le texte nomme l'entreprise
        # (« LE SURSAUT recrute… »), c'est elle : il faut son vrai logo. Sinon, recruteur confidentiel.
        o["employeur"] = employeur_dans_texte(o.get("texte", ""))
    # Règle HSA : le nom de l'organisation est toujours écrit entièrement en majuscules.
    o["employeur"] = re.sub(r"\s+", " ", o["employeur"]).strip().upper()
    if confidentiel(o["employeur"]):
        o["employeur"] = ""  # « ENTREPRISE », « Confidentiel »… : recruteur confidentiel
    if o["employeur"]:
        o["titre"] = re.sub(re.escape(o["employeur"]), o["employeur"], o["titre"], flags=re.I)
    emp = o["employeur"] or "RECRUTEUR CONFIDENTIEL"
    v = ville(o)
    type_ = type_contrat(o["titre"], o.get("texte", ""), o.get("emploi_type", ""))
    titre_court = coupe(o["titre"], 90)
    titre = f"{titre_court} – {emp}" if o["employeur"] else f"{titre_court} – {v}"
    limite = o["date_limite"]
    lim_txt = date_fr(limite)
    src = SOURCES.get(o["source"], o["source"])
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
    cles = [
        "<p><strong>📋 Informations clés du poste</strong></p>",
        f"<p><strong>🏢 Employeur :</strong> {html.escape(emp)}</p>",
        f"<p><strong>💼 Poste :</strong> {html.escape(o['titre'])}</p>",
        f"<p><strong>📄 Type d'opportunité :</strong> {type_}</p>",
        f"<p><strong>📍 Lieu :</strong> {html.escape(o.get('lieu') or v)}</p>",
        f"<p><strong>🗂️ Secteur :</strong> {html.escape(o.get('secteur') or fam_lib)}</p>",
    ]
    if o.get("niveau"):
        cles.append(f"<p><strong>🎓 Niveau demandé :</strong> {html.escape(o['niveau'])}</p>")
    cles += [
        f"<p><strong>🗓️ Publiée le :</strong> {date_fr(o['date_publication'])}</p>",
        (f"<p><strong>⛔ Date limite :</strong> {lim_txt}</p>" if not o["limite_estimee"] else
         f"<p><strong>⛔ Date limite :</strong> non précisée par le recruteur (offre affichée jusqu'au {lim_txt})</p>"),
    ]
    fiche_html = cles + [
        ESPACE, ESPACE, "<p><strong>📝 L'offre</strong></p>", ESPACE, paragraphes(o["texte"]),
        ESPACE, ESPACE, "<p><strong>🚀 Comment postuler ?</strong></p>",
        "<ul>" + "".join(post) + "</ul>" if post else f"{J}Suivez les instructions de l'offre ci-dessus.</p>",
        ESPACE,
        f'{J}<strong>Source :</strong> offre publiée sur <a href="{html.escape(o["lien_source"])}" target="_blank" rel="noopener">{src}</a>'
        + (f" (relayée par {html.escape(o['relais'])})" if o.get("relais") and o["source"] == "linkedin" else "") + ".</p>",
        f"{J}<strong>⚠️ Attention :</strong> un recrutement ne doit jamais être payant. Ne versez jamais d'argent "
        "(frais de dossier, de formation ou de visite médicale) à un recruteur. Signalez toute demande suspecte à HSA.</p>",
        ESPACE,
        f"<p><strong>{SIGNATURE_HSA}.</strong></p>",
        f'<p>👉 <a href="{SITE}">Rejoins HSA</a> : opportunités, réseau et visibilité pour les talents africains.</p>',
    ]
    seo_titre = coupe(f"{titre_court} – {emp if o['employeur'] else v}", 62)
    seo_desc = coupe(f"Emploi {v} : {emp} recrute {titre_court}. "
                     + (f"Date limite : {lim_txt}. " if not o["limite_estimee"] else "")
                     + "Détails et candidature sur HSA.", 155)
    # Rubrique « Nous contacter » : la ligne téléphone (champ contact) ne contient qu'un numéro,
    # la ligne e-mail (nouveauChamp1) l'adresse e-mail. Jamais d'URL ni de texte dans le champ téléphone.
    contact = format_tel(o["telephones"][0]) if o["telephones"] else "Non communiqué"
    lien_postuler = lien_candidature(o)
    # Règle HSA : l'image est toujours le vrai logo de l'organisation (trouvé sur son site, LinkedIn,
    # ses réseaux ou Google). Seule exception : recruteur confidentiel ou nom inconnu -> image « RC ».
    # Jamais de visuel de secteur, d'image générique ou de logo fabriqué. Sans vrai logo, l'offre attend.
    if confidentiel(o["employeur"]):
        logo = LOGO_RC
    else:
        logo = (logos or {}).get(cle_employeur(emp))
        if not logo:
            return None, fam_cle
    data = {
        "title_fld": titre[:200],
        "titreDeLopportunit": titre[:200],
        "nomDeLinstitution": emp[:120],
        "nouveauChamp2": fam_lib,  # le filtre « Type » de la page devient un filtre par secteur
        "dateDeDbut": {"$date": o["date_publication"] + "T00:00:00Z"},
        "dateDeFin": {"$date": limite + "T23:59:59Z"},
        "brveDescription": breve,
        "description_fld": sans_markdown("\n".join(fiche_html)),
        "contact": contact[:200],
        "prix": type_,  # la case « prix » de la carte et de la fiche affiche le type d'opportunité
        "nomEtPrnoms": emp[:120],  # rubrique « Responsable » : le nom de l'entreprise
        "seoTitre": seo_titre,
        "seoDescription": seo_desc,
        "secteur": fam_lib,
        "ville": v,
        "pays": pays_drapeau(v)[0],
        "drapeau": pays_drapeau(v)[1],
        "niveau": o.get("niveau") or "",
        "sourceOffre": o["lien_source"],
        "lienPostuler": lien_postuler,  # cible du bouton « Postuler à cette offre »
        "cleSource": o["cle"],
        "image_fld": logo,
        "logo": logo,
    }
    if o["emails"]:
        data["nouveauChamp1"] = o["emails"][0]
    elif o["telephones"]:
        data["nouveauChamp1"] = "Pas d'e-mail public – contactez le recruteur au numéro ci-dessous"
    else:
        data["nouveauChamp1"] = "Pas d'e-mail public – postulez avec le bouton « Postuler à cette offre »"
    # Données structurées Google for Jobs (l'URL de la page est ajoutée après l'insertion).
    jp = {
        "@context": "https://schema.org", "@type": "JobPosting",
        "title": o["titre"][:150],
        # Wix vide tout le bloc JSON-LD s'il contient une balise : description en texte brut.
        "description": re.sub(r"\s+", " ", breve + " " + re.sub(r"[<>]", " ", o["texte"]))[:4000].strip(),
        "datePosted": o["date_publication"], "validThrough": limite + "T23:59:59+00:00",
        "employmentType": {"Stage": "INTERN", "Consultance": "CONTRACTOR", "CDD": "TEMPORARY", "Intérim": "TEMPORARY",
                           "Volontariat": "VOLUNTEER", "Temps partiel": "PART_TIME"}.get(type_, "FULL_TIME"),
        "hiringOrganization": {"@type": "Organization", "name": emp},
        "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": v if v not in ("Côte d'Ivoire", "Intérieur du pays") else "Abidjan", "addressCountry": "CI"}},
        "industry": fam_lib, "directApply": False,
    }
    data["seoJsonLd"] = json.dumps(jp, ensure_ascii=False)
    return data, fam_cle


SOURCES = {"educarriere": "EduCarrière", "novojob": "Novojob", "africarrieres": "AfriCarrières", "aej": "Agence Emploi Jeunes", "linkedin": "LinkedIn", "jobivoire": "Jobivoire"}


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
    logos_f = opt("--logos")
    logos = json.loads(Path(logos_f).read_text()) if logos_f and Path(logos_f).exists() else {}
    sigs = {v.get("signature") for v in reg.values() if isinstance(v, dict)}
    # Offres écartées à la relecture (qualité, hors périmètre) : jamais reproposées.
    rej_f = reg_f.with_name("rejets.json")
    ecartees = set(json.loads(rej_f.read_text())) if rej_f.exists() else set()
    today = aujourdhui()
    # Une offre qui expire aujourd'hui ou demain n'est plus utile au lecteur : on la saute.
    from datetime import timedelta
    demain2 = (date.fromisoformat(today) + timedelta(days=2)).isoformat()
    lot, rejets, vues, sans_logo = [], {}, set(), set()
    offres = []
    for f in a:
        offres += json.loads(Path(f).read_text())
    # EduCarrière d'abord (offre complète et vérifiée), puis LinkedIn.
    ordre = list(SOURCES)
    offres.sort(key=lambda o: (ordre.index(o["source"]) if o["source"] in ordre else 9, o.get("date_limite", "")))
    def rej(r): rejets[r] = rejets.get(r, 0) + 1
    for o in offres:
        if o["cle"] in reg or o["cle"] in vues:
            rej("déjà publiée"); continue
        if o["cle"] in ecartees:
            rej("écartée à la relecture"); continue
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
        data, fam = fiche(o, visuels, logos)
        if data is None:
            # Pas encore de vrai logo : l'offre attend qu'on le trouve (liste dans le rapport).
            rej("en attente du logo de l'organisation"); sans_logo.add(o["employeur"]); vues.discard(o["cle"])
            continue
        lot.append({"cle": o["cle"], "signature": sig, "date_limite": o["date_limite"], "famille": fam, "data": data})
        if len(lot) >= maxi:
            break
    out_f.write_text(json.dumps(lot, ensure_ascii=False))
    rapport = {"fiches": len(lot), "rejets": rejets,
               "par_source": {s: sum(1 for x in lot if x["cle"].startswith(s)) for s in SOURCES},
               "par_famille": {}, "logos_a_trouver": sorted(sans_logo)}
    for x in lot:
        rapport["par_famille"][x["famille"]] = rapport["par_famille"].get(x["famille"], 0) + 1
    out_f.with_suffix(".rapport.json").write_text(json.dumps(rapport, ensure_ascii=False, indent=1))
    print(json.dumps(rapport, ensure_ascii=False))


if __name__ == "__main__":
    main()
