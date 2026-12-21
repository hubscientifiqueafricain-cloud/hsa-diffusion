"""Outils communs à la collecte des offres d'emploi en Côte d'Ivoire."""
import re, unicodedata
from datetime import date, datetime, timedelta, timezone

VILLES_CI = [
    "côte d'ivoire", "cote d'ivoire", "côte d’ivoire", "cote d’ivoire", "cote divoire", "rci",
    "abidjan", "yamoussoukro", "bouaké", "bouake", "san-pédro", "san pedro", "san-pedro", "korhogo",
    "daloa", "gagnoa", "abengourou", "grand-bassam", "grand bassam", "bingerville", "anyama",
    "cocody", "plateau", "marcory", "yopougon", "treichville", "koumassi", "abobo", "adjamé", "adjame",
    "port-bouët", "port-bouet", "riviera", "angré", "angre", "deux plateaux", "zone 4", "vridi",
    "alépé", "alepe", "dabou", "agboville", "divo", "soubré", "soubre", "odienné", "odienne",
    "séguéla", "seguela", "bondoukou", "touba", "ferkessédougou", "ferkessedougou", "dimbokro",
    "aboisso", "jacqueville", "assinie", "sassandra", "tiassalé", "tiassale", "duékoué", "duekoue",
    "guiglo", "katiola", "boundiali", "issia", "sinfra", "toumodi", "bonoua", "adzopé", "adzope",
    "daoukro", "bouaflé", "bouafle", "mankono", "tengréla", "tengrela", "lakota", "oumé", "oume",
    "intérieur du pays", "interieur du pays", "songon", "bassam", "man,", "à man", "(man)",
]
PAYS_ETRANGERS = [
    "bénin", "benin", "sénégal", "senegal", "mali", "burkina", "togo", "guinée", "guinee", "niger",
    "cameroun", "gabon", "congo", "rdc", "tchad", "maroc", "tunisie", "algérie", "france", "belgique",
    "canada", "portugal", "espagne", "allemagne", "ghana", "nigeria", "kenya", "rwanda", "madagascar",
    "mauritanie", "liberia", "sierra leone", "centrafrique", "djibouti", "comores", "dubaï", "dubai",
    "qatar", "arabie", "luxembourg", "suisse", "italie", "royaume-uni", "usa", "états-unis",
    "dakar", "lomé", "lome", "cotonou", "porto-novo", "abomey", "bamako", "ouagadougou", "conakry",
    "niamey", "douala", "yaoundé", "yaounde", "libreville", "kinshasa", "brazzaville", "accra", "lagos",
    "n'djamena", "nouakchott", "monrovia", "freetown",
]

# Abidjan vit à l'heure UTC toute l'année.
def aujourdhui():
    return datetime.now(timezone.utc).date().isoformat()


def offre_vide(source, ident):
    return {
        "cle": f"{source}:{ident}", "source": source, "id_source": ident,
        "titre": "", "employeur": "", "lieu": "", "zone": "", "pays_code": "", "secteur": "",
        "niveau": "", "contrat": "", "date_publication": "", "date_limite": "", "limite_estimee": False,
        "texte": "", "lien_source": "", "emails": [], "telephones": [], "liens": [],
    }


def nettoyer(s):
    s = re.sub(r"\s+", " ", (s or "").replace("\u200b", "")).strip()
    return s


def sans_accents(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def est_cote_divoire(o):
    """Vrai si l'offre est en Côte d'Ivoire."""
    lieu = f" {o.get('lieu','')} {o.get('zone','')} ".lower()
    if o["source"] == "educarriere":
        if o.get("pays_code") not in ("CI", ""):
            return False
        if re.search(r"sous-r[ée]gion|international|afrique", o.get("zone", ""), re.I):
            # Offres « Sous-Région » : on ne garde que celles dont le lieu cite la Côte d'Ivoire.
            return any(v in lieu for v in VILLES_CI)
        if any(re.search(rf"\b{re.escape(p)}\b", lieu) for p in PAYS_ETRANGERS) and not any(v in lieu for v in VILLES_CI):
            return False
        if re.search(r"\bau (portugal|canada|maroc|s[ée]n[ée]gal|b[ée]nin|mali|togo)\b|\ben (france|belgique|espagne|allemagne|guin[ée]e)\b", o.get("titre", ""), re.I):
            return False
        return True
    # Posts LinkedIn : le lieu indiqué (ou à défaut le texte) doit citer la Côte d'Ivoire.
    # Un post dont l'en-tête (titre, « recrute à », 📍) situe le poste à l'étranger est écarté.
    tete = " ".join(o.get("texte", "").splitlines()[:4]).lower()
    lignes_lieu = " ".join(re.findall(r"📍[^\n]*|recrute (?:à|au|en) [^\n.,]*", o.get("texte", ""), re.I)).lower()
    for zone in (lignes_lieu, tete):
        if any(re.search(rf"\b{re.escape(p)}\b", zone) for p in PAYS_ETRANGERS) and not any(v in zone for v in VILLES_CI):
            return False
    t = (o.get("lieu") or o.get("texte", "")).lower()
    if any(v in t for v in VILLES_CI):
        if o.get("lieu") and any(re.search(rf"\b{re.escape(p)}\b", o["lieu"].lower()) for p in PAYS_ETRANGERS) \
                and not any(v in o["lieu"].lower() for v in VILLES_CI):
            return False
        return True
    return False


RE_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
RE_TEL = re.compile(r"(?:\+?225[\s.]?)?\b(?:0[1579]|2[1-7])(?:[\s.]?\d{2}){4}\b")
RE_URL = re.compile(r"https?://[^\s<>\"')\]]+")


def extraire_contacts(texte):
    emails = list(dict.fromkeys(e.rstrip(".") for e in RE_EMAIL.findall(texte)
                                if not re.search(r"educarriere|plainte@", e, re.I)))
    tels = list(dict.fromkeys(nettoyer(t) for t in RE_TEL.findall(texte)))
    liens = list(dict.fromkeys(u.rstrip(".,;") for u in RE_URL.findall(texte)
                               if not re.search(r"educarriere\.ci|linkedin\.com/feed|/hashtag/", u)))
    return {"emails": emails[:3], "telephones": tels[:2], "liens": liens[:3]}


MOIS = {"janvier": 1, "janv": 1, "fevrier": 2, "fevr": 2, "fev": 2, "mars": 3, "avril": 4, "avr": 4,
        "mai": 5, "juin": 6, "juillet": 7, "juil": 7, "aout": 8, "septembre": 9, "sept": 9, "sep": 9,
        "octobre": 10, "oct": 10, "novembre": 11, "nov": 11, "decembre": 12, "dec": 12,
        "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6, "july": 7,
        "august": 8, "september": 9, "october": 10, "november": 11, "december": 12}

RE_LIMITE = re.compile(
    r"(date\s+limite[^:\n]{0,40}?|au\s+plus\s+tard[^:\n]{0,20}?|avant\s+le|jusqu.au|deadline[^:\n]{0,20}?|cl[ôo]ture[^:\n]{0,30}?|expire[^:\n]{0,15}?)"
    r"\s*:?\s*(?:le\s+)?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)?\s*,?\s*([^\n]{0,40})", re.I)


def lire_date(s, ref):
    """Lit une date en français ou en chiffres ; ref = date de publication (date)."""
    s0 = sans_accents(s.lower())
    m = re.search(r"\b(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2,4}))?\b", s0)
    if m:
        j, mo, a = int(m.group(1)), int(m.group(2)), m.group(3)
    else:
        m = re.search(r"\b(\d{1,2})(?:er)?\s+([a-z]+)\.?\s*(\d{4})?", s0)
        if not m or m.group(2) not in MOIS:
            return None
        j, mo, a = int(m.group(1)), MOIS[m.group(2)], m.group(3)
    if a:
        a = int(a)
        a = a + 2000 if a < 100 else a
    else:
        a = ref.year
    try:
        d = date(a, mo, j)
    except ValueError:
        return None
    if not m.group(3) and d < ref - timedelta(days=7):
        d = date(a + 1, mo, j)  # « 5 janvier » écrit en décembre
    return d


def trouver_date_limite(texte, ref):
    for m in RE_LIMITE.finditer(texte):
        d = lire_date(m.group(2), ref)
        if d and ref - timedelta(days=3) <= d <= ref + timedelta(days=120):
            return d.isoformat()
    return ""


# ---------------------------------------------------------------------------
# Périmètre validé par l'utilisateur le 20/12/2026 : postes qualifiés (en général Bac+2 et plus,
# techniciens BTS/DUT compris), stages qualifiés et téléconseillers. On écarte les petits métiers.
METIERS_ECARTES = [
    r"chauffeur", r"conducteur (?:de|d'engins?|poids|bus|camion|vl|pl)\b", r"coursier", r"gardien", r"vigile",
    r"agent(?:e|s|es)? de s[ée]curit[ée]", r"agent(?:e|s|es)? de gardiennage", r"agents? de contr[ôo]le des prestations de s[ée]curit", r"indrive", r"agents? d.usine", r"cynophile", r"agents? simples?", r"op[ée]rateurs? radio", r"\bvtc\b", r"yango", r"op[ée]rat(?:eur|rice)s? (?:de production|de ligne|manitou|pont|btp|unit[ée]|machine|de chargeuse|chargeuse)", r"agents? hydrauliques?", r"m[ée]nag[èe]re", r"nounou", r"baby-?sitter",
    r"agent(?:e|s|es)? d'entretien", r"agent(?:e|s|es)? de nettoyage", r"technicien(?:ne)? de surface", r"femme de m[ée]nage",
    r"man(?:œ|oe)uvre", r"magasinier", r"serveu(?:r|se)", r"caissi(?:er|[èe]re)", r"vendeu(?:r|se)", r"livreur",
    r"plongeu(?:r|se)", r"cuisini(?:er|[èe]re)", r"chef de cuisine", r"sous-?\s*chef de cuisine", r"de cuisine", r"aide[- ]cuisin", r"jardinier", r"blanchisseu", r"porteur",
    r"manutentionnaire", r"[ée]chafaudeur", r"carreleur", r"ma[çc]on", r"peintre en b[âa]timent", r"ferrailleur",
    r"soudeur", r"plombier", r"menuisier", r"monteur[- ]poseur", r"aide[- ]", r"domestique", r"pompiste",
    r"h[ôo]tesse", r"coffrage", r"concierge", r"standardiste", r"employ[ée]e? de maison", r"agent(?:e)? de propret[ée]", r"boulanger", r"p[âa]tissier",
    r"technicien", r"m[ée]canicien", r"[ée]lectricien", r"climaticien",
    r"coiffeu", r"esth[ée]ticienne", r"couturi[èe]re", r"tailleur", r"barman", r"commis", r"chargeur", r"tourneur", r"rayonniste", r"m[ée]tiers de bouche", r"partenaire commercial", r"responsable de salle", r"[ée]lectrom[ée]canicien",
]
RE_ECARTE = re.compile(r"\b(?:" + "|".join(METIERS_ECARTES) + r")", re.I)
RE_GARDE_FORCE = re.compile(r"t[ée]l[ée]conseill|t[ée]l[ée]-conseill|t[ée]l[ée]op[ée]rat|conseiller client|centre d'appels?|call ?center", re.I)
NIVEAUX_BAS = re.compile(r"^(?:sans dipl[ôo]me|cepe|cep|bepc|cap|aucun|niveau 3e|niveau terminale|terminale|premi[eè]re|seconde|cm[12]|[3-6] ?[eè]me|bac\s*$|bac-?\s*1?$)", re.I)


RE_ROLE = re.compile(r"responsable|charg[ée]|assistant|directeu|directri|manager|ing[ée]nieu|technici|comptab|commerci|analyst|stagiaire|\bstages?\b|chef|d[ée]veloppeu|consultant|expert|agent|conseill|coordinat|superviseu|juriste|contr[ôo]leu|auditeu|m[ée]decin|pharmacien|infirmi|secr[ée]tai|gestionnai|business|officer|specialist|sp[ée]cialiste|\bhead\b|\blead\b|tr[ée]sori|[ée]pid[ée]miolog|[ée]ducat|enseignant|formateu|designer|architect|\bdata\b|marketing|communication|acheteu|logisticien|planificat|op[ée]rateu|t[ée]l[ée]conseill|attach[ée]|d[ée]l[ée]gu[ée]|repr[ée]sentant|administrat|auditor|engineer|developer|accountant|coordinator|supervisor|advisor|scientist|chercheu|statisticien|économiste|economist|professeur|juriste|avocat|notaire|qhse|\bhse\b|\bdaf\b|\bdrh\b|\bdg\b|postes?\b|profils?\b|cadres?\b|dirigeants?|vendeur|sales|account|controller|officer|associate|analyste|lead|head|manager|recruteu|chauffeur|caissi|serveu|gardien|agent|nounou|livreu|plombier|soudeu|ma[çc]on|cuisini|magasini|employ[ée]|ouvrier|op[ée]rat|technico|r[ée]dact|journalist|graphist|animat|caissi|gestion|assistante?|guide|pilote|m[ée]canicien|[ée]lectricien|topograph|g[ée]olog|biolog|chimist|laborantin|nutritionn|sage-femme|kin[ée]|psycholog|sociolog|traduct|interpr[èe]te|community|webmaster|int[ée]grat|testeu|product owner|scrum|devops|admin|coordonnat|informatici|help ?desk|representative|m[ée]treu|monteur vid[ée]o|video editor|assistance de direction|dessinat|infographi|photograph|vid[ée]aste|pr[ée]parateur en pharmacie|inspecteu|actuaire|banquier|n[ée]gociat|prospecteu|facturi|recouvr|superintendent|fiscaliste|customer service|inspector|automaticien|webmarket|conducteur des travaux|infograph|opticien|t[ée]l[ée]fundrais|encadreur de langue|r[ée]gisseu|bureau m[ée]thodes", re.I)


def dans_perimetre(o):
    """Renvoie (True, '') ou (False, raison)."""
    if not RE_ROLE.search(o.get("titre", "")):
        return False, "intitulé sans métier identifiable"
    titre = sans_accents(o.get("titre", "")).lower().replace("\u2019", "'")
    if RE_GARDE_FORCE.search(titre):
        return True, ""
    if re.search(r"nettoyage|menage|entretien des locaux", titre):
        return False, "métier hors périmètre"
    # Techniciens et petits métiers : hors périmètre (sauf niveau ingénieur, chef ou responsable).
    if RE_ECARTE.search(o.get("titre", "").replace("\u2019", "'")) or RE_ECARTE.search(titre):
        # « Chef de chantier », « Responsable des achats » restent ; « Chef plombier » est un métier écarté.
        if not re.search(r"\b(ingenieur|responsable|directeur|manager|coordonnat|superviseur|chef de (projet|service|chantier)|charge(?:e|s|es)?\b)", titre):
            return False, "métier hors périmètre"
    niv = (o.get("niveau") or "").strip()
    if niv and NIVEAUX_BAS.search(niv):
        # Le niveau Bac seul reste accepté pour les postes commerciaux (liste « On garde »).
        if not (re.match(r"bac\s*$", niv, re.I) and re.search(r"commerci|attache|deleguee? medical", titre)):
            return False, f"niveau {niv}"
    return True, ""


RE_ARNAQUE = re.compile(r"frais (?:de|d')\s*(?:dossier|inscription|formation|traitement)|mobile money|orange money|wave\b.*(?:envoy|pay)|payer \d|versement de \d", re.I)


def signature(titre, employeur):
    """Clé de doublon : mots significatifs du titre + premier mot de l'employeur."""
    vides = {"h", "f", "un", "une", "des", "de", "du", "la", "le", "les", "et", "en", "a", "au", "pour", "recrute",
             "recrutement", "offre", "emploi", "poste", "abidjan", "cote", "divoire", "ivoire", "d", "l", "e", "s"}
    t = re.sub(r"[^a-z0-9 ]", " ", sans_accents(titre.lower()))
    mots = sorted({m for m in t.split() if m not in vides and len(m) > 1})
    emp = re.sub(r"[^a-z0-9 ]", " ", sans_accents((employeur or "").lower())).split()
    return " ".join(mots) + "|" + (emp[0] if emp else "")


# Type d'opportunité affiché sur la carte et la fiche (champ « prix » de la collection).
_CONTRATS = [
    (r"\bstages?\b|stagiaires?|\binterns?(?:hip)?\b", "Stage"),
    (r"alternance|apprenti", "Alternance"),
    (r"\bCDI\b|dur[ée]e ind[ée]termin[ée]e|permanent contract", "CDI"),
    (r"\bCDD\b|dur[ée]e d[ée]termin[ée]e|fixed[- ]term", "CDD"),
    (r"consultant|consultance|freelance|prestataire|\bTDR\b|termes de r[ée]f[ée]rence", "Consultance"),
    (r"int[ée]rim", "Intérim"),
    (r"volontaire|volontariat|\bVSC\b|\bVNU\b|\bUNV\b|b[ée]n[ée]volat", "Volontariat"),
]
_CONTRATS_TEXTE = [
    (r"\bCDI\b|[Dd]ur[ée]e ind[ée]termin[ée]e", "CDI"),
    (r"\bCDD\b|[Dd]ur[ée]e d[ée]termin[ée]e", "CDD"),
    (r"[Cc]ontrat de (?:consultance|prestation)|[Mm]ission de consultance", "Consultance"),
    (r"(?:recrut\w*|recherch\w*)\s+(?:un |une |des |\(?\d+\)? )?(?:jeunes? )?stagiaires?|[Cc]ontrat de stage|[Ss]tage (?:pr[ée]-?embauche|professionnel|acad[ée]mique|de fin)", "Stage"),
    (r"\b[Ii]nt[ée]rim\b", "Intérim"),
    (r"\bVSC\b|[Vv]olontariat", "Volontariat"),
]
_TYPES_JSONLD = {"INTERN": "Stage", "PART_TIME": "Temps partiel", "CONTRACTOR": "Consultance",
                 "TEMPORARY": "CDD", "VOLUNTEER": "Volontariat"}


def type_contrat(titre, texte="", emploi_type=""):
    """Stage, CDI, CDD, Consultance… ; « Emploi » quand l'offre ne le précise pas."""
    trouve = [(m.start(), lib) for motif, lib in _CONTRATS for m in [re.search(motif, titre, re.I)] if m]
    if trouve:
        return min(trouve)[1]
    # Dans le corps, seuls les termes de contrat sans ambiguïté comptent (« stagiaires » ou
    # « consultants » y désignent souvent des collègues, pas le poste).
    trouve = [(m.start(), lib) for motif, lib in _CONTRATS_TEXTE for m in [re.search(motif, texte[:3000])] if m]
    if trouve:
        return min(trouve)[1]
    et = emploi_type if isinstance(emploi_type, str) else (emploi_type or [""])[0]
    return _TYPES_JSONLD.get(et, "Emploi")
