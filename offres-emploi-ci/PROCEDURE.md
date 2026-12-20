# Offres d'emploi Côte d'Ivoire : procédure quotidienne

Page du site : https://www.hubscientifiqueafricain.com/ajout-opportunite (page « Emploi »).
Collection Wix : `Ajouterunepublication` (site `57eee5dd-c841-4dd0-bed9-bb4b17c73aac`).
Sources : EduCarrière (site public) et posts LinkedIn (pas la rubrique Emplois de LinkedIn).
Objectif : au moins 200 offres par jour si les sources en fournissent autant ; chaque offre est supprimée
dès que sa date limite est passée.

Tous les messages à l'utilisateur sont en français. Aucun service payant.

## Fichiers partagés

- `/mnt/project-files/offres-emploi-ci/registre.json` : clés déjà publiées (anti-doublon).
  S'il est inaccessible, le reconstruire depuis le CMS (étape 1).
- `/mnt/project-files/offres-emploi-ci/visuels-wix.json` : visuel Wix par secteur (copie dans `visuels/`).
- `/mnt/project-files/offres-emploi-ci/lots/` : lots publiés (archive).

## Étapes

1. **Nettoyage** : exécuter `wix_nettoyer.js` avec ExecuteWixAPI. Il supprime les offres dont la date limite
   est passée et renvoie l'usage CMS du site. Si l'usage dépasse 3 400 sur 4 000, publier au plus
   `4 000 - 400 - usage` offres aujourd'hui et le signaler.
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
4. **Fiches** :
   `python3 fiches.py --registre registre.json --visuels visuels-wix.json --sortie lot.json --max 600 /tmp/ec.json /tmp/li.json`
   Contrôler `lot.rapport.json` et relire une dizaine de titres : pas de titre tronqué ou absurde,
   pas de métier exclu (chauffeur, gardien, ménagère, vendeuse, livreur, etc.), pas de demande d'argent.
5. **Publication** : `python3 emballer.py lot.json lot.png` ; ExecuteWixAPI `generate-upload-url`
   (dossier `/offres-emploi-ci/lots`) ; `curl -X PUT --data-binary @lot.png -H "Content-Type: image/png" <url>` ;
   exécuter `wix_publier.js` en remplaçant `MEDIA_ID` par l'identifiant renvoyé.
   Puis `python3 registre_maj.py registre.json lot.json` et copier le lot dans `lots/`.
   Supprimer ensuite le fichier PNG du lot dans la médiathèque Wix.
6. **Vérification** : ouvrir la page Emploi et deux fiches sur mobile (Playwright, iPhone) : la page
   s'affiche, les liens de candidature et de source répondent, le bloc JSON-LD JobPosting n'est pas vide.
7. **Compte rendu** (moins de 80 mots) : offres publiées par source, offres supprimées, total en ligne,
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
