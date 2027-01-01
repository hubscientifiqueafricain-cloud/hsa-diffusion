"""Familles de métiers : chaque offre reçoit une famille (filtre « Secteur » et visuel de la fiche)."""
import re
from commun import sans_accents

# (clé, libellé affiché, couleur d'accent, motifs reconnus dans le secteur + l'intitulé)
FAMILLES = [
    ("relation-client", "Relation client", "#E8A317", r"teleconseil|tele-conseil|teleoperat|centre d.appel|call ?center|relation client|service client|conseiller client"),
    ("informatique", "Informatique et numérique", "#2F80ED", r"informati|(?<!business )(?<!agent )developp?eur(?! (?:commercial|de produits|d.affaires))|devops|\bdata\b|digital|numerique|reseau|telecom|cyber|\bsoc\b|logiciel|\bit\b|\bweb\b|systeme d.information|cloud|\bia\b|ftth|fibre optique|technolog|securite (?:informatique|l\d)|analyste securite|service desk|flutter|mobile developer"),
    ("finance", "Finance, comptabilité et audit", "#27AE60", r"compta|financ|audit|banque|bancaire|banking|tresor|fiscal|controle de gestion|controleur|credit|assurance|microfinance|caisse d.epargne|recouvrement|\bdaf\b|risque|clientele des particuliers"),
    ("sante", "Santé et pharmacie", "#EB5757", r"sante|medec|medical|pharma|epidemio|infirmi|sage-femme|clinique|hopital|biolog|laborantin|nutrition"),
    ("commerce", "Commerce et vente", "#D35400", r"commerci|vente|\bsales\b|vendeu|business develop|clientele|key account|chef de produit|achat|distribution|negoce|immobili|attache|delegue"),
    ("marketing-communication", "Marketing et communication", "#9B51E0", r"marketing|communication|community|journalis|media|evenementiel|graphis|design|relations publiques|brand"),
    ("rh-admin-juridique", "RH, administration et juridique", "#56CCF2", r"ressources humaines|\brh\b|capital humain|recrutement|administrati|assistan|secretai|juridi|jurist|droit|avocat|moyens generaux|office manager|paie"),
    ("logistique", "Logistique et transport", "#828282", r"logisti|transport|transit|douane|\bimport\b|supply|approvisionn|stock|entrepot|shipping|maritime|aerien"),
    ("ong-developpement", "ONG, développement et recherche", "#BB6BD9", r"\bong\b|humanitaire|suivi.{0,4}evaluation|programme|coordinat|project|field supervisor|projet de developpement|cooperation|giz|unicef|pnud|onu|recherche|chercheur|plaidoyer|gouvernance"),
    ("education", "Éducation et formation", "#F2C94C", r"enseign|formateur|formation|education|professeur|ecole|universit|pedagog|tuteur"),
    ("agriculture-environnement", "Agriculture et environnement", "#219653", r"agri|agro|elevage|environnement|foret|cacao|anacarde|hevea|changement climatique|\bferme\b|eau et assainissement|peche"),
    ("btp-industrie", "BTP, ingénierie et industrie", "#F2994A", r"btp|genie civil|travaux|chantier|ingenieu|batiment|electri|mecani|maintenance|industri|mine|minier|geolog|energie|petrol|topograph|qhse|hse|qualite|production|usine|technicien"),
]
AUTRE = ("autres", "Autres métiers qualifiés", "#BDBDBD")


def famille(secteur, titre):
    t = sans_accents(f"{titre} {secteur}".lower())
    # Le suivi-évaluation est un métier de projet, même pour un poste d'assistant.
    if re.search(r"suivi.{0,4}evaluation", sans_accents(titre.lower())):
        return next((c, l) for c, l, _, _ in FAMILLES if c == "ong-developpement")
    # L'intitulé prime sur le secteur de l'entreprise.
    for cle, lib, coul, motif in FAMILLES:
        if re.search(motif, sans_accents(titre.lower())):
            return cle, lib
    for cle, lib, coul, motif in FAMILLES:
        if re.search(motif, t):
            return cle, lib
    return AUTRE[0], AUTRE[1]
