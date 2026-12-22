# Page Emploi (/ajout-opportunite) : mode de publication depuis le 22 déc. 2026

## Ce qui ne change pas pour la collecte
- On publie toujours dans la collection `Ajouterunepublication`, avec les mêmes champs, `cleSource` compris (obligatoire).
- `wix_publier.js` reste le script de publication. Son anti-doublon lit maintenant aussi les clés du stock (EmploiStock).
- Les offres apparaissent sur la page dès leur publication. La page lit la collection en direct.

## Ce qui change
- Toutes les heures (à h+20), la tâche du site `backend/emploiSync.js` range dans `EmploiStock` les offres
  qui ont un `cleSource` et qui ont plus d'une heure. Elles sont groupées par paquets (environ 45 offres par élément),
  puis retirées de la collection. La collection reste presque vide : la limite de 4 000 éléments n'est plus un frein.
- La même tâche retire du stock les offres dont la date limite est passée. `wix_nettoyer.js` reste utile pour l'heure en cours.
- Une offre rangée ne se modifie plus par son identifiant dans la collection (`wix_maj.js`).
  Pour la corriger : la republier (même cleSource, même titre), elle remplace l'ancienne au rangement suivant.
- Le comptage « usage CMS » de `wix_nettoyer.js` n'est plus le bon indicateur : la limite par jour n'a plus lieu d'être
  (garder seulement un maximum de 1 000 offres par heure de publication).
- Les offres SANS `cleSource` (membres, partenaires, Brand Impact, organisations) ne sont jamais rangées :
  elles restent dans la collection, modifiables et supprimables normalement.

## Vérifier
- Page : https://www.hubscientifiqueafricain.com/ajout-opportunite
- Sitemap des fiches (déclaré dans robots.txt) : https://www.hubscientifiqueafricain.com/_functions/sitemapEmploi

## Revenir en arrière
- L'ancienne page existe toujours (préfixe `ajout-opportunite-ancienne`, non indexée).
- Retour : remettre le préfixe `ajout-opportunite` sur l'ancien routeur et un autre préfixe sur le routeur Velo,
  recopier les fiches du stock dans la collection (format identique, champ par champ : voir `versFiche` dans `backend/emploiStock.js`),
  retirer la tâche `synchroniserEmploiStock` de `jobs.config`.
- Sauvegarde Wix complète du CMS avant la bascule : 5522ceeb-a612-4522-9718-0e5c85f35f16 (22 déc. 2026, 12 h 48).
