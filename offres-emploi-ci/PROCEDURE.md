# Offres d'emploi Côte d'Ivoire : procédure quotidienne

Page du site : https://www.hubscientifiqueafricain.com/ajout-opportunite (page « Emploi »).
Collection Wix : `Ajouterunepublication` (site `57eee5dd-c841-4dd0-bed9-bb4b17c73aac`).
Sources : EduCarrière (site public) et posts LinkedIn (pas la rubrique Emplois de LinkedIn).
Objectif (utilisateur, 22/12/2026) : jusqu'à 500 offres par jour si les sources en fournissent autant ; chaque offre
est supprimée dès que sa date limite est passée.
QUALITÉ D'ABORD (utilisateur, 22/12/2026) : aucune offre douteuse ou fausse. Mieux vaut moins d'offres qu'une offre
qui entache la crédibilité de HSA : recruteur identifiable, contact ou lien de candidature cohérent avec l'employeur,
pas de demande d'argent, pas d'adresse e-mail anonyme pour un grand groupe, pas de promesse irréaliste.
PRIORITÉ CÔTE D'IVOIRE (utilisateur, 22/12/2026) : les offres basées en Côte d'Ivoire passent en premier ;
les offres à l'étranger ne viennent qu'en complément.
STOCKAGE GROUPÉ (depuis le 22/12/2026, voir NOUVEAU-MODE-PUBLICATION.md) : on publie toujours dans
Ajouterunepublication avec cleSource ; chaque heure (h+20) le site range les offres de plus d'une heure dans
EmploiStock et retire celles dont la date limite est passée. La limite d'usage CMS n'est plus un frein :
au plus 1 000 offres par heure de publication. Ne jamais retirer une offre encore valable sans accord de l'utilisateur.

Tous les messages à l'utilisateur sont en français. Aucun service payant.

## Fichiers partagés

- `/mnt/project-files/offres-emploi-ci/registre.json` : clés déjà publiées (anti-doublon).
  S'il est inaccessible, le reconstruire depuis le CMS (étape 1).
- `/mnt/project-files/offres-emploi-ci/visuels-wix.json` : visuel Wix par secteur (copie dans `visuels/`).
- `/mnt/project-files/offres-emploi-ci/lots/` : lots publiés (archive).

## Étapes

1. **Nettoyage** : exécuter `wix_nettoyer.js` avec ExecuteWixAPI. Il supprime les offres dont la date limite
   est passée (dans la collection ; le stock est nettoyé par le site) et renvoie l'usage CMS, qui reste bas.
   Une offre déjà rangée ne se corrige plus avec wix_maj.js : la republier (même cleSource, même titre).
   Registre absent : exécuter `wix_etat.js`, puis `python3 registre_depuis_cms.py <fichier résultat> registre.json`.
2. **EduCarrière** (dans le conteneur, 15 à 40 min selon la lenteur du site) :
   `nohup python3 educarriere.py registre.json /tmp/ec.json 60 0.5 > /tmp/ec.out 2> /tmp/ec.log &`
   Ne lit que les offres absentes du registre. Suivre `/tmp/ec.log`.
3. **LinkedIn** (navigateur intégré de l'ordinateur de l'utilisateur, son compte connecté, rythme modéré) :
   pour chaque mot-clé de `mots-cles-linkedin.txt`, ouvrir la recherche de contenus des dernières 24 h
   (`https://www.linkedin.com/search/results/content/?keywords=<mot-clé>&datePosted=%22past-24h%22&sortBy=%22date_posted%22`),
   puis suivre `linkedin_extraire.js` (défilement, puis extraction). Garder les fichiers de résultat.
   Si l'ordinateur n'est pas connecté, publier EduCarrière seul et le dire dans le compte rendu.
   `python3 linkedin.py <résultats...> --sortie /tmp/li.json`
3 bis. **Novojob, AfriCarrières et Agence Emploi Jeunes** (ajoutés le 21/12/2026, robots.txt autorisent la collecte) :
   `python3 novojob.py registre.json /tmp/nj.json 30 0.4` et `python3 africarrieres.py registre.json /tmp/ac.json 15 0.4`,
   puis `python3 aej.py registre.json /tmp/aej.json 15 0.4` (Agence Emploi Jeunes, vraies dates limites).
   Leurs dates limites sont souvent estimées (30 jours après publication) : la fiche dit alors « Postulez rapidement ».
   Sur AfriCarrières, un « recruteur » qui est un secteur (« Commerce/Ventes »…) devient recruteur confidentiel.
   Emploi.ci et GoAfrica renvoient 403 (protection anti-robot) : ne pas les contourner.
3 ter. **Jobivoire** (ajouté le 22/12/2026, sitemap public, vraies dates limites et logos des recruteurs) :
   `python3 jobivoire.py registre.json /tmp/jv.json 600 0.4`. Beaucoup d'offres doublonnent EduCarrière :
   fiches.py les écarte. Contrôler les titres (métiers manuels, serveurs, ouvriers : hors périmètre).
4. **Logos des employeurs** — RÈGLE ABSOLUE : l'image de chaque offre est toujours le vrai logo de
   l'organisation. Seule exception : recruteur confidentiel ou nom inconnu → image « RC »
   (`emploi-logo-recruteur-confidentiel.jpg`, déjà dans `fiches.py`). Jamais de visuel de secteur,
   d'image générique, de tuile au nom de l'entreprise ni de logo fabriqué.
   - Chercher le logo dans cet ordre : logo EduCarrière de l'offre, page LinkedIn officielle de
     l'entreprise (vérifier qu'il s'agit bien d'elle : ville, site, secteur ; refuser les pages
     « À propos » créées automatiquement), site officiel, page Facebook, Google Images.
     Pour une offre venue d'un post LinkedIn : ouvrir le post ; s'il est publié par la page de
     l'entreprise (ou de sa filiale qui recrute), son avatar est le logo. Si le post vient d'un
     agrégateur, lire le texte (site, e-mail, activité) pour retrouver la bonne page.
   - Raccourci : `site-media/v1/files/import` avec l'URL publique du logo (LinkedIn, Wikimedia…)
     fait télécharger l'image par Wix lui-même, sans passer par le conteneur.
   - Si aucun logo n'existe nulle part (petite structure sans présence en ligne), ne pas publier l'offre.
   - Télécharger, regarder l'image (logo net, bonne entreprise, pas déformé), la centrer dans un carré
     600x600 sur fond blanc, l'envoyer (generate-upload-url + curl PUT) et ajouter son
     `wix:image://v1/<id>/<nom>#originWidth=600&originHeight=600` dans `logos-wix.json`
     (clé = `cle_employeur(nom)`). Copier aussi dans `/mnt/project-files/offres-emploi-ci/logos-wix.json`.
   - `fiches.py` met de côté toute offre dont l'organisation n'a pas encore de vrai logo et en donne la
     liste dans `lot.rapport.json` (`logos_a_trouver`). Chercher ces logos, puis relancer `fiches.py`.
5. **Fiches** :
   `python3 fiches.py --registre registre.json --visuels visuels-wix.json --logos logos-wix.json --sortie lot.json --max 600 /tmp/ec.json /tmp/nj.json /tmp/ac.json /tmp/aej.json /tmp/li.json /tmp/jv.json`
   Le type d'opportunité (Stage, CDI, CDD, Consultance…, sinon « Emploi ») va dans le champ `prix`
   (affiché en haut de la carte et dans la fiche), le nom de l'entreprise dans `nomEtPrnoms` (rubrique Responsable).
   Une offre écartée à la relecture va dans `rejets.json` (clé de l'offre) : fiches.py ne la repropose plus.
   Contrôler `lot.rapport.json` et relire une dizaine de titres : pas de titre tronqué ou absurde,
   pas de métier exclu (chauffeur, gardien, ménagère, vendeuse, livreur, etc.), pas de demande d'argent.
6. **Publication** : `python3 emballer.py lot.json lot.png` ; ExecuteWixAPI `generate-upload-url`
   (dossier `/offres-emploi-ci/lots`) ; `curl -X PUT --data-binary @lot.png -H "Content-Type: image/png" <url>` ;
   exécuter `wix_publier.js` en remplaçant `MEDIA_ID` par l'identifiant renvoyé.
   Puis `python3 registre_maj.py registre.json lot.json` et copier le lot dans `lots/`.
   Supprimer ensuite le fichier PNG du lot dans la médiathèque Wix.
7. **Vérification** : ouvrir la page Emploi et deux fiches sur mobile (Playwright, iPhone) : la page
   s'affiche, les liens de candidature et de source répondent, le bloc JSON-LD JobPosting n'est pas vide.
8. **Compte rendu** (moins de 80 mots) : offres publiées par source, offres supprimées, total en ligne,
   usage CMS, problème éventuel.

## Règles de tri (validées par l'utilisateur)

Gardé : postes qualifiés (Bac+2 et plus en général), dont chargé de projet, comptable, auditeur, ingénieur,
développeur, data analyst, juriste, RH, commercial, communication, médecin, pharmacien, enseignant-chercheur,
suivi-évaluation, stages qualifiés, techniciens BTS/DUT, et téléconseiller.
Écarté : chauffeur, coursier, gardien, agent de sécurité, ménagère, nounou, agent d'entretien, manœuvre,
magasinier, serveur, caissière, vendeuse en boutique, livreur, et tout poste non qualifié.
Offres hors Côte d'Ivoire, offres expirées ou qui expirent sous 2 jours, annonces qui demandent de l'argent :
écartées. Sans date limite (LinkedIn), la fiche expire 21 jours après le post.

## Pièges connus

- Wix vide tout le bloc JSON-LD s'il contient une balise HTML : description en texte brut (fiches.py le fait).
- Le bac à sable Wix ne lit pas les sites externes : le lot passe par une image PNG de la médiathèque.
- LinkedIn : défilement uniquement dans des appels attendus ; pas de défilement en tâche de fond.
- EduCarrière est parfois très lent : relancer plus tard plutôt que d'insister.

## Mise à jour de fiches déjà en ligne

Régénérer les fiches avec `fiches.fiche()` (liste `[{cle, data}]`), emballer, envoyer, puis exécuter
`wix_maj.js` : il garde l'identifiant, le titre (donc l'adresse) et l'URL des données structurées.
