// Espace organisation HSA — application (vanilla JS), même design que Mon espace.
// Données reçues de la page Wix : { type: 'organisation', ... } (voir backend/hsaOrganisation.web.js).
(function () {
  var SITE = 'https://www.hubscientifiqueafricain.com';
  var D = null;               // données reçues
  var S = { page: lirePage(), theme: lireTheme(), menu: false, lanceur: false, org: 0, form: null, msg: '', err: '', envoi: false, talents: null, tq: '', rev: null, filtre: 'tous' };
  var F = {};                 // valeurs de formulaire en cours (non rendues à chaque frappe)
  var IMG = {};               // images choisies (dataURL compressées)

  function lirePage() { try { var m = /[?&#]onglet=([a-z]+)/.exec(window.location.href); if (m) return m[1]; } catch (e) {} return window.__ORG_PAGE || 'accueil'; }
  function lireTheme() { try { return localStorage.getItem('hsa-theme-org') || 'clair'; } catch (e) { return 'clair'; } }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(n) { n = Math.round(n || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function dateFr(d) { if (!d) return ''; var x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function ini(t) { return String(t || 'HSA').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  function org() { return (D && D.orgs && D.orgs[S.org]) || null; }
  function set(o) { for (var k in o) S[k] = o[k]; rendre(); }
  function go(url) { if (window.__hsaGo) window.__hsaGo(url); else window.location.href = url; }
  function rpc(fn, args) { return window.__hsaRpc ? window.__hsaRpc(fn, args) : Promise.reject(new Error('Indisponible en aperçu.')); }
  function devis(s) { return SITE + '/devis?service=' + encodeURIComponent('Organisation · ' + s); }

  // ---------- Icônes ----------
  var I = {
    accueil: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    presse: 'M4 4h13v16H6a2 2 0 0 1-2-2zM17 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h3',
    page: 'M4 21V5l8-3v19M12 8h8v13M8 8v.01M8 12v.01M8 16v.01M16 12v.01M16 16v.01M2 21h20',
    catalogue: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
    actu: 'M5 12h14M12 5l7 7-7 7',
    recherche: 'M9 3h6M10 3v6L4 19a1 1 0 0 0 .9 1.5h14.2A1 1 0 0 0 20 19l-6-10V3',
    emploi: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18',
    candid: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
    culture: 'M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z',
    talents: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    opp: 'M12 2l2.9 6.9L22 10l-5.5 4.8L18 22l-6-3.6L6 22l1.5-7.2L2 10l7.1-1.1z',
    event: 'M8 2v4M16 2v4M3 9h18M5 5h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    campagne: 'M3 11l18-8-8 18-2-8z',
    partenaire: 'M8 12l3 3 5-6M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
    abo: 'M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z',
    equipe: 'M17 21v-2a4 4 0 0 0-3-3.9M7 21v-2a4 4 0 0 1 4-4h0M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 3.1a4 4 0 0 1 0 7.8',
    reglages: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    idee: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
    oeil: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    membre: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'
  };
  function svg(d, w) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"></path></svg>'; }

  // ---------- Types de contenus (vitrine, recrutement, rayonnement) ----------
  var TYPES = {
    catalogue: { nom: 'Produits et services', un: 'un produit ou service', icone: 'catalogue', intro: 'Présente ce que ton organisation propose : solutions, équipements, formations, analyses, accompagnement. Comme sur une page entreprise LinkedIn, chaque élément a son lien.',
      champs: [['titre', 'Nom du produit ou service', 'text', true], ['categorie', 'Catégorie', 'select', false, ['Solution technologique', 'Équipement', 'Formation', 'Analyse et laboratoire', 'Conseil et accompagnement', 'Financement', 'Autre']], ['description', 'Description (à qui ça sert, ce que ça change)', 'textarea', true], ['tarif', 'Tarif indicatif (facultatif)', 'text'], ['lien', 'Lien pour en savoir plus', 'url']] },
    actualite: { nom: 'Actualités', un: 'une actualité', icone: 'actu', intro: 'Annonce une levée de fonds, un prix, un nouveau partenariat, un résultat de recherche. L’équipe HSA relit puis diffuse auprès de la communauté.',
      champs: [['titre', 'Titre de l’actualité', 'text', true], ['texte', 'Texte (5 à 10 lignes)', 'textarea', true], ['lien', 'Lien (communiqué, article, vidéo)', 'url'], ['image', 'Image (facultatif)', 'image']] },
    projet: { nom: 'Recherche et projets', un: 'un projet ou une publication', icone: 'recherche', intro: 'Comme sur ResearchGate : tes projets de recherche, publications, brevets et jeux de données, avec les équipes et partenaires.',
      champs: [['titre', 'Titre du projet ou de la publication', 'text', true], ['nature', 'Nature', 'select', true, ['Projet de recherche', 'Publication scientifique', 'Brevet', 'Jeu de données', 'Prototype']], ['description', 'Résumé', 'textarea', true], ['partenaires', 'Équipe et partenaires', 'text'], ['lien', 'Lien (DOI, site du projet)', 'url']] },
    emploi: { nom: 'Offres d’emploi', un: 'une offre', icone: 'emploi', intro: 'Publie tes postes, stages, thèses et post-doctorats. Les offres validées sont diffusées dans les Opportunités HSA et envoyées aux membres dont le profil correspond.',
      champs: [['titre', 'Intitulé du poste', 'text', true], ['contrat', 'Type de contrat', 'select', true, ['CDI', 'CDD', 'Stage', 'Alternance', 'Thèse', 'Post-doctorat', 'Mission / consultance', 'Bénévolat']], ['lieu', 'Lieu', 'text', true], ['mode', 'Mode de travail', 'select', false, ['Sur site', 'Hybride', 'À distance']], ['description', 'Missions et profil recherché', 'textarea', true], ['dateLimite', 'Date limite de candidature', 'date'], ['lien', 'Lien ou e-mail pour postuler', 'text', true]] },
    culture: { nom: 'Culture et équipe', un: 'un élément', icone: 'culture', intro: 'Comme sur Welcome to the Jungle : montre qui vous êtes. Valeurs, témoignages de l’équipe, vie au bureau, avantages. C’est ce qui donne envie aux talents de vous rejoindre.',
      champs: [['titre', 'Titre (ex. « Nos valeurs », « Une journée avec Awa, ingénieure »)', 'text', true], ['rubrique', 'Rubrique', 'select', true, ['Valeurs', 'Témoignage', 'Avantages', 'Vie d’équipe', 'Chiffres clés']], ['texte', 'Texte', 'textarea', true], ['image', 'Photo (facultatif)', 'image']] },
    opportunite: { nom: 'Opportunités', un: 'une opportunité', icone: 'opp', intro: 'Appels à projets, bourses, concours, financements, programmes d’incubation. HSA les publie dans la rubrique Opportunités, référencée sur Google, et alerte les membres concernés.',
      champs: [['titre', 'Titre de l’opportunité', 'text', true], ['nature', 'Type', 'select', true, ['Appel à projets', 'Bourse', 'Concours / prix', 'Financement', 'Incubation / accélération', 'Appel à candidatures', 'Autre']], ['description', 'Description, critères et avantages', 'textarea', true], ['dateLimite', 'Date limite', 'date'], ['lien', 'Lien officiel', 'url', true]] },
    evenement: { nom: 'Événements', un: 'un événement', icone: 'event', intro: 'Conférences, webinaires, ateliers, journées portes ouvertes. Annonce-les à la communauté scientifique HSA.',
      champs: [['titre', 'Nom de l’événement', 'text', true], ['date', 'Date', 'date', true], ['format', 'Format', 'select', false, ['En présentiel', 'En ligne', 'Hybride']], ['lieu', 'Lieu', 'text'], ['description', 'Programme et public visé', 'textarea', true], ['lien', 'Lien d’inscription', 'url']] }
  };

  // ---------- Menu ----------
  var MENU = [
    { nom: 'Tableau de bord', items: [['accueil', 'Accueil', 'accueil'], ['stats', 'Statistiques', 'stats'], ['presse', 'Mentions et presse', 'presse']] },
    { nom: 'Ma vitrine', items: [['page', 'Ma page', 'page'], ['catalogue', 'Produits et services', 'catalogue'], ['actualite', 'Actualités', 'actu'], ['projet', 'Recherche et projets', 'recherche']] },
    { nom: 'Recruter', items: [['emploi', 'Offres d’emploi', 'emploi'], ['candidatures', 'Candidatures', 'candid'], ['culture', 'Culture et équipe', 'culture'], ['talents', 'Vivier de talents', 'talents']] },
    { nom: 'Rayonner', items: [['opportunite', 'Opportunités', 'opp'], ['evenement', 'Événements', 'event'], ['campagnes', 'Campagnes', 'campagne'], ['partenariats', 'Partenariats', 'partenaire']] },
    { nom: 'Compte', items: [['abonnement', 'Abonnement', 'abo'], ['equipe', 'Équipe et accès', 'equipe'], ['parametres', 'Paramètres', 'reglages'], ['suggestions', 'Suggestions', 'idee']] }
  ];
  var NOMS = {}; MENU.forEach(function (g) { g.items.forEach(function (it) { NOMS[it[0]] = it[1]; }); });

  var LANCEUR = [
    { nom: 'Publier', items: [['emploi', 'Offre d’emploi', 'emploi'], ['opportunite', 'Opportunité', 'opp'], ['evenement', 'Événement', 'event'], ['actualite', 'Actualité', 'actu']] },
    { nom: 'Ma vitrine', items: [['catalogue', 'Produit ou service', 'catalogue'], ['projet', 'Projet', 'recherche'], ['culture', 'Culture', 'culture'], ['voir', 'Voir ma page', 'oeil']] },
    { nom: 'Développer', items: [['talents', 'Talents', 'talents'], ['campagnes', 'Campagne', 'campagne'], ['partenariats', 'Partenariat', 'partenaire'], ['membre', 'Mon espace', 'membre']] }
  ];

  // ---------- Calculs ----------
  function contenus(type) { var o = org(); return ((o && o.contenus) || []).filter(function (c) { return !type || c.type === type; }); }
  function etapes(o) {
    if (!o) return [];
    return [
      { ok: !!o.logo, t: 'Ajouter le logo', go: 'page' },
      { ok: !!o.couverture, t: 'Ajouter une image de couverture', go: 'page' },
      { ok: (o.description || '').length > 200, t: 'Décrire l’organisation (200 caractères ou plus)', go: 'page' },
      { ok: !!(o.tel || o.email), t: 'Renseigner un contact', go: 'page' },
      { ok: !!o.site, t: 'Ajouter le site web', go: 'page' },
      { ok: contenus('catalogue').length > 0, t: 'Présenter un produit ou service', go: 'catalogue' },
      { ok: contenus('emploi').length > 0, t: 'Publier une offre d’emploi', go: 'emploi' },
      { ok: contenus('culture').length > 0, t: 'Montrer votre culture d’équipe', go: 'culture' }
    ];
  }
  function score(o) {
    if (!o) return 0;
    var e = etapes(o), pct = e.filter(function (x) { return x.ok; }).length / e.length;
    var m = Math.min(1, (o.mentions || []).length / 10), v = Math.min(1, (o.vuesMentions || 0) / 5000), c = Math.min(1, ((o.contenus || []).length) / 10);
    return Math.round(pct * 40 + m * 25 + v * 20 + c * 15);
  }
  function statutPill(st) {
    if (st === 'publie') return '<span class="pill p-ok">Publié</span>';
    if (st === 'refuse') return '<span class="pill p-at">À revoir</span>';
    return '<span class="pill p-in">En relecture HSA</span>';
  }

  // ---------- Rendu des pages ----------
  function kpis(list) { return '<section class="k4">' + list.map(function (k) { return '<div class="carte kpi"><p class="eyebrow">' + esc(k[0]) + '</p><div class="val">' + k[1] + '</div><span class="tend neutre">' + esc(k[2] || '') + '</span></div>'; }).join('') + '</section>'; }
  function carte(eyebrow, titre, corps, action) { return '<section class="carte"><div class="tete"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h2>' + esc(titre) + '</h2></div>' + (action || '') + '</div>' + corps + '</section>'; }
  function vide(t) { return '<p class="doux" style="font-size:14px;padding:6px 0">' + t + '</p>'; }
  function bouton(lib, act, cls, arg) { return '<button class="btn ' + (cls || 'btn-v') + '" data-act="' + act + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : '') + '>' + esc(lib) + '</button>'; }
  function lienBtn(lib, href, cls) { return '<a class="btn ' + (cls || 'btn-v') + '" href="' + esc(href) + '">' + esc(lib) + '</a>'; }
  function ligneMention(x) { return '<div class="ligne"><div class="vig">' + svg(I.presse) + '</div><div style="flex:1;min-width:0"><a class="lien-t t" href="' + esc(x.url) + '">' + esc(x.titre) + '</a><p class="m">' + esc(dateFr(x.date)) + ' · ' + fmt(x.vues) + ' lectures · ' + fmt(x.likes) + ' j’aime</p></div></div>'; }

  function pAccueil(o) {
    var e = etapes(o), faits = e.filter(function (x) { return x.ok; }).length, pct = Math.round(faits / e.length * 100);
    var prenom = ((D.membre && D.membre.nom) || '').split(/\s+/)[0];
    var h = '<section class="hero" style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap"><div><h1 style="margin-top:10px">Bonjour' + (prenom ? ' ' + esc(prenom) : '') + ', ' + esc(o.nom) + ' <em>rayonne</em>.</h1><p class="doux" style="margin-top:6px">Ta vitrine, tes recrutements et ta visibilité dans l’écosystème HSA, au même endroit.</p></div>'
      + (D.solutions && D.solutions.actif ? '<span class="chip or">Solutions HSA ' + esc(D.solutions.formule || '') + ' actives</span>' : lienBtn('Découvrir Solutions HSA', SITE + '/entreprises', 'btn-or')) + '</section>';
    h += kpis([['Score de visibilité', score(o) + '<span style="font-size:15px" class="faible"> /100</span>', 'Page, mentions et contenus'], ['Mentions dans HSA', fmt((o.mentions || []).length), 'Articles qui vous citent'], ['Lectures', fmt(o.vuesMentions), 'Des articles qui vous citent'], ['Offres publiées', fmt(contenus('emploi').length), contenus().filter(function (c) { return c.statut !== 'publie'; }).length + ' contenu(s) en relecture']]);
    var af = e.map(function (x) { return '<div class="ligne"><span class="pill ' + (x.ok ? 'p-ok' : 'p-at') + '">' + (x.ok ? 'Fait' : 'À faire') + '</span><button class="lien-b t" style="font-weight:500" data-act="page" data-arg="' + x.go + '">' + esc(x.t) + '</button>' + (x.ok ? '' : '<button class="btn btn-v btn-p" data-act="page" data-arg="' + x.go + '">Faire</button>') + '</div>'; }).join('');
    var men = (o.mentions || []).slice(0, 4).map(ligneMention).join('') || vide('Aucun article HSA ne cite encore ' + esc(o.nom) + '. Propose une actualité : l’équipe HSA la relit puis la diffuse.');
    h += '<div class="g2">' + carte('Presse', 'Dernières mentions dans HSA', men, bouton('Proposer une actualité', 'form', 'btn-v', 'actualite'))
      + '<section class="carte"><div class="tete"><div><p class="eyebrow">À faire</p><h2>Page complétée à ' + pct + ' %</h2></div></div><div class="barre" style="margin-bottom:12px"><i style="width:' + pct + '%"></i></div>' + af + '</section></div>';
    var actions = [['emploi', 'Recruter', 'Publie une offre d’emploi, un stage ou une thèse.'], ['opportunite', 'Lancer un appel', 'Appel à projets, bourse, concours ou financement.'], ['catalogue', 'Faire connaître une offre', 'Présente un produit, un service, une formation.'], ['talents', 'Trouver des talents', 'Cherche des chercheurs par discipline ou mot-clé.'], ['campagnes', 'Toucher la communauté', 'Mets en avant une annonce auprès de 300+ chercheurs.'], ['evenement', 'Annoncer un événement', 'Webinaire, conférence, atelier, portes ouvertes.']];
    h += carte('Actions rapides', 'Que veux-tu faire aujourd’hui ?', '<div class="k3">' + actions.map(function (a) { return '<button class="carte" style="padding:16px;background:var(--champ);text-align:left;cursor:pointer;font:inherit;color:inherit" data-act="' + (TYPES[a[0]] ? 'form' : 'page') + '" data-arg="' + a[0] + '"><p class="t" style="font-weight:700">' + esc(a[1]) + '</p><p class="faible" style="font-size:13px;margin-top:4px">' + esc(a[2]) + '</p></button>'; }).join('') + '</div>');
    if ((D.opportunites || []).length) h += carte('Écosystème', 'Dernières opportunités publiées sur HSA', '<div class="k3">' + D.opportunites.slice(0, 3).map(function (x) { return '<a class="carte opp-c" href="' + esc(x.url) + '" style="padding:16px;background:var(--champ)"><span class="pill p-at">Opportunité</span><p class="t" style="font-weight:700;margin-top:8px">' + esc(x.titre) + '</p><p class="faible" style="font-size:12px;margin-top:4px">' + esc(dateFr(x.date)) + '</p><p style="font-size:13px;font-weight:700;margin-top:8px;color:var(--ort)">Voir →</p></a>'; }).join('') + '</div>', bouton('Publier la mienne', 'form', 'btn-v', 'opportunite'));
    return h;
  }

  function pStats(o) {
    var sc = score(o), parType = Object.keys(TYPES).map(function (k) { return [TYPES[k].nom, contenus(k).length]; });
    var maxT = Math.max(1, Math.max.apply(null, parType.map(function (x) { return x[1]; })));
    var men = (o.mentions || []).slice().sort(function (a, b) { return b.vues - a.vues; }).slice(0, 6), maxV = Math.max(1, men[0] ? men[0].vues : 1);
    var h = '<section class="carte score" style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:24px;align-items:center;background:linear-gradient(135deg,rgba(255,204,0,.15),rgba(255,179,71,.05) 60%,rgba(255,255,255,.03));border-color:rgba(255,204,0,.35)">'
      + '<div style="position:relative;width:130px;height:130px"><svg viewBox="0 0 120 120" width="130" height="130"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--piste)" stroke-width="12"></circle><circle cx="60" cy="60" r="52" fill="none" stroke="var(--or)" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (sc * 3.267).toFixed(1) + ' 400" transform="rotate(-90 60 60)"></circle></svg><div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center"><div><b style="font:800 36px \'Bricolage Grotesque\',sans-serif;color:var(--ort);display:block;line-height:1">' + sc + '</b><span class="faible" style="font-size:12px">sur 100</span></div></div></div>'
      + '<div><h1 style="font-size:clamp(22px,3vw,32px)">Score de visibilité : <span style="color:var(--ort)">' + sc + '</span></h1><p class="doux" style="margin-top:6px">Il combine la complétude de ta page (40 %), les mentions dans les articles HSA (25 %), leurs lectures (20 %) et tes contenus publiés (15 %). Complète ta page et publie régulièrement pour le faire monter.</p></div></section>';
    h += kpis([['Mentions', fmt((o.mentions || []).length), 'Articles HSA'], ['Lectures', fmt(o.vuesMentions), 'Articles qui vous citent'], ['J’aime', fmt((o.mentions || []).reduce(function (a, x) { return a + (x.likes || 0); }, 0)), 'Sur ces articles'], ['Contenus', fmt(contenus().length), contenus().filter(function (c) { return c.statut === 'publie'; }).length + ' publiés']]);
    var barres = function (list, max, suff) { return list.map(function (x) { return '<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;margin-bottom:5px"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x[0]) + '</span><b class="num">' + fmt(x[1]) + (suff || '') + '</b></div><div class="barre"><i style="width:' + Math.round(x[1] / max * 100) + '%"></i></div></div>'; }).join(''); };
    h += '<div class="g2e">' + carte('Portée', 'Articles qui vous citent les plus lus', men.length ? barres(men.map(function (x) { return [x.titre, x.vues]; }), maxV) : vide('Pas encore de mention mesurée.'))
      + carte('Activité', 'Tes contenus par rubrique', barres(parType, maxT)) + '</div>';
    return h;
  }

  function pPresse(o) {
    var men = (o.mentions || []).map(ligneMention).join('') || vide('Aucun article HSA ne cite encore ' + esc(o.nom) + '.');
    return carte('Mentions et presse', (o.mentions || []).length + ' article(s) HSA citent ' + o.nom, men, bouton('Proposer une actualité', 'form', 'btn-or', 'actualite'))
      + carte('Faire parler de vous', 'Obtenir un article HSA', '<p class="doux" style="font-size:14px;max-width:64ch">L’équipe éditoriale HSA peut écrire un article sur un résultat, un produit ou un projet de ton organisation, puis le diffuser sur le site, la newsletter et les réseaux.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' + lienBtn('Demander un article', devis('Article sur notre organisation'), 'btn-or') + bouton('Proposer une actualité', 'form', 'btn-v', 'actualite') + '</div>');
  }

  var CHAMPS_PAGE = [['nom', 'Nom de l’organisation', 'text'], ['type', 'Type d’organisation', 'select', ['Entreprise', 'Start-up', 'Université', 'Centre de recherche', 'Laboratoire', 'ONG', 'Fondation', 'Fonds d\'investissement', 'Incubateur / accélérateur', 'Institution publique', 'Organisation internationale', 'Média', 'Autre']], ['breve', 'Accroche (une phrase, 160 caractères)', 'text'], ['description', 'Présentation complète', 'textarea'], ['localisation', 'Ville, pays', 'text'], ['creation', 'Année de création', 'text'], ['site', 'Site web', 'url'], ['email', 'E-mail de contact public', 'email'], ['tel', 'Téléphone', 'text'], ['oppType', 'Ce que vous proposez aux membres', 'text'], ['linkedin', 'Page LinkedIn', 'url']];
  function champ(c, val, pre) {
    var id = (pre || '') + c[0], v = val == null ? '' : val;
    if (c[2] === 'textarea') return '<label class="champ">' + esc(c[1]) + '<textarea data-f="' + id + '" rows="6">' + esc(v) + '</textarea></label>';
    if (c[2] === 'select') { var opts = c[3] && c[3].push ? c[3] : c[4]; return '<label class="champ">' + esc(c[1]) + '<select data-f="' + id + '"><option value="">Choisir…</option>' + (opts || []).map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>'; }
    if (c[2] === 'image') return '<label class="champ">' + esc(c[1]) + '<input type="file" accept="image/*" data-img="' + id + '"><span class="art-ok" data-imgok="' + id + '">' + (IMG[id] ? 'Image prête' : '') + '</span></label>';
    return '<label class="champ">' + esc(c[1]) + '<input type="' + (c[2] || 'text') + '" data-f="' + id + '" value="' + esc(v) + '"></label>';
  }
  function pPage(o) {
    var v = function (k) { return F['p_' + k] != null ? F['p_' + k] : o[k]; };
    var apercu = '<div class="vgn" style="margin-bottom:6px"><div class="img" style="height:130px;background:' + (o.couverture ? 'url(' + esc(o.couverture) + ') center/cover' : 'linear-gradient(135deg,#3a1a06,#7a4b0e)') + '"></div><div class="corps" style="padding-top:0"><div style="display:flex;gap:12px;align-items:flex-end;margin-top:-30px"><div style="position:relative;z-index:1;width:64px;height:64px;border-radius:16px;background:#fff center/cover no-repeat;border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.2);' + (o.logo ? 'background-image:url(' + esc(o.logo) + ')' : '') + ';display:grid;place-items:center;color:#8a5600;font:800 18px \'Bricolage Grotesque\'">' + (o.logo ? '' : esc(ini(o.nom))) + '</div></div><p class="t" style="font-size:18px;margin-top:8px">' + esc(o.nom) + '</p><p class="m" style="-webkit-line-clamp:3">' + esc(o.breve || '') + '</p><div class="pied">' + (o.type ? '<span class="chip">' + esc(o.type) + '</span>' : '') + (o.localisation ? '<span class="chip">' + esc(o.localisation) + '</span>' : '') + '</div></div></div>';
    var h = '<div class="g2"><section class="carte"><div class="tete"><div><p class="eyebrow">Ma page</p><h2>Informations publiques</h2></div>' + (o.url ? lienBtn('Voir ma page', o.url) : '') + '</div><div class="form-art" style="margin-top:0">'
      + CHAMPS_PAGE.map(function (c) { return champ(c, v(c[0]), 'p_'); }).join('')
      + champ(['logo', 'Logo (carré)', 'image'], null, 'p_') + champ(['couverture', 'Image de couverture (large)', 'image'], null, 'p_')
      + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + bouton(S.envoi ? 'Enregistrement…' : 'Enregistrer les modifications', 'savePage', 'btn-or') + (S.msg ? '<span class="art-msg">' + esc(S.msg) + '</span>' : '') + (S.err ? '<span class="art-msg err">' + esc(S.err) + '</span>' : '') + '</div></div></section>'
      + '<div style="display:grid;gap:18px;align-content:start">' + carte('Aperçu', 'Ta carte dans l’annuaire', apercu) + carte('Conseil', 'Une page qui attire', '<p class="doux" style="font-size:14px">Une page avec logo, couverture, présentation détaillée et contact reçoit nettement plus de visites. Pense aux mots-clés de ton domaine : ils servent au référencement sur Google.</p>') + '</div></div>';
    return h;
  }

  function formContenu(type, item) {
    var T = TYPES[type], d = (item && item.data) || {};
    return '<section class="carte"><div class="tete"><div><p class="eyebrow">' + (item ? 'Modifier' : 'Ajouter') + '</p><h2>' + esc(item ? (item.titre || T.un) : 'Ajouter ' + T.un) + '</h2></div>' + bouton('Fermer', 'fermerForm') + '</div><div class="form-art" style="margin-top:0">'
      + T.champs.map(function (c) { return champ(c, F['c_' + c[0]] != null ? F['c_' + c[0]] : (c[0] === 'titre' && item ? item.titre : d[c[0]]), 'c_'); }).join('')
      + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + bouton(S.envoi ? 'Envoi…' : (item ? 'Enregistrer' : 'Envoyer à HSA'), 'saveContenu', 'btn-or', item ? item.id : '') + (S.err ? '<span class="art-msg err">' + esc(S.err) + '</span>' : '') + '</div>'
      + '<p class="art-ok">Chaque contenu est relu par l’équipe HSA avant diffusion, en général sous 48 heures.</p></div></section>';
  }
  function pContenus(type) {
    var T = TYPES[type], list = contenus(type);
    var h = '<section class="hero"><p class="eyebrow">' + esc(T.nom) + '</p><h1 style="margin-top:6px">' + esc(T.nom) + '</h1><p class="doux" style="margin-top:6px;max-width:70ch">' + esc(T.intro) + '</p></section>';
    if (S.msg) h += '<div class="bandeau"><span class="pill p-ok">Envoyé</span><p>' + esc(S.msg) + '</p></div>';
    if (S.form && S.form.type === type) h += formContenu(type, S.form.item);
    var lignes = list.map(function (c) {
      var d = c.data || {}, meta = [d.contrat, d.nature, d.categorie, d.rubrique, d.lieu, d.format, d.date ? dateFr(d.date) : '', d.dateLimite ? 'Jusqu’au ' + dateFr(d.dateLimite) : ''].filter(Boolean).join(' · ');
      return '<div class="ligne"><div class="vig">' + svg(I[T.icone]) + '</div><div style="flex:1;min-width:0"><p class="t">' + esc(c.titre) + '</p><p class="m">' + esc(meta || ('Ajouté le ' + dateFr(c.date))) + '</p></div>' + statutPill(c.statut) + '<button class="btn btn-v btn-p" data-act="edit" data-arg="' + esc(c.id) + '">Modifier</button><button class="btn btn-v btn-p" data-act="suppr" data-arg="' + esc(c.id) + '" aria-label="Retirer">Retirer</button></div>';
    }).join('');
    h += carte(list.length + ' élément(s)', 'Mes ' + T.nom.toLowerCase(), lignes || vide('Rien pour l’instant. Ajoute ' + T.un + ' : c’est rapide.'), (S.form && S.form.type === type) ? '' : bouton('Ajouter ' + T.un, 'form', 'btn-or', type));
    if (type === 'emploi') h += carte('Conseil', 'Une offre qui attire les bons profils', '<p class="doux" style="font-size:14px">Précise le salaire ou la gratification quand c’est possible, le mode de travail et les étapes du recrutement. Ajoute aussi des éléments dans Culture et équipe : les candidats regardent qui vous êtes avant de postuler.</p>', bouton('Culture et équipe', 'page', 'btn-v', 'culture'));
    return h;
  }

  function pCandidatures() {
    var offres = contenus('emploi');
    return carte('Recrutement', 'Candidatures reçues', vide(offres.length ? 'Les candidatures arrivent pour l’instant directement sur le lien ou l’e-mail indiqué dans chaque offre. Le suivi des candidatures dans HSA (tri, notes, statut) arrive bientôt.' : 'Publie une première offre pour recevoir des candidatures.'), bouton('Publier une offre', 'form', 'btn-or', 'emploi'))
      + carte('Tes offres', offres.length + ' offre(s)', offres.map(function (c) { return '<div class="ligne"><div class="vig">' + svg(I.emploi) + '</div><div style="flex:1;min-width:0"><p class="t">' + esc(c.titre) + '</p><p class="m">' + esc([(c.data || {}).contrat, (c.data || {}).lieu].filter(Boolean).join(' · ')) + '</p></div>' + statutPill(c.statut) + '</div>'; }).join('') || vide('Aucune offre.'));
  }

  function pTalents() {
    var h = '<section class="hero"><p class="eyebrow">Vivier de talents</p><h1 style="margin-top:6px">Trouve des chercheurs et des experts</h1><p class="doux" style="margin-top:6px;max-width:70ch">Cherche parmi les membres HSA qui ont choisi un profil public : par discipline, université, mot-clé ou compétence. Contacte-les depuis leur profil.</p></section>';
    var res = S.talents;
    var liste = res === 'charge' ? vide('Recherche en cours…') : !res ? vide('Tape une discipline, un mot-clé ou une université, par exemple « agronomie », « data », « Université de Lomé ».') : res.length ? '<div class="vignettes">' + res.map(function (m) {
      return '<a class="vgn" href="' + esc(m.url) + '"><div class="img" style="height:90px;background:linear-gradient(135deg,#3a1a06,#7a4b0e)"><span class="plat">' + esc(m.raison || 'Membre HSA') + '</span></div><div class="corps" style="padding-top:0"><div style="position:relative;z-index:1;width:58px;height:58px;border-radius:50%;margin-top:-30px;border:3px solid #fff;background:#f3e3c3 center/cover no-repeat;' + (m.photo ? 'background-image:url(' + esc(m.photo) + ')' : '') + ';display:grid;place-items:center;color:#8a5600;font:800 16px \'Bricolage Grotesque\'">' + (m.photo ? '' : esc(ini(m.nom))) + '</div><p class="t">' + esc(m.nom) + '</p><p class="m">' + esc([m.titre, m.univ].filter(Boolean).join(' · ')) + '</p><div class="pied"><span class="chip or">Voir le profil</span></div></div></a>';
    }).join('') + '</div>' : vide('Aucun profil public ne correspond. Essaie un mot plus large.');
    h += '<section class="carte"><div class="rech" style="margin-top:0"><input type="search" data-f="tq" placeholder="Discipline, mot-clé, université…" value="' + esc(S.tq) + '" aria-label="Rechercher des talents"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 16px">' + ['Agronomie', 'Santé publique', 'Data et IA', 'Énergie', 'Économie', 'Biotechnologie'].map(function (x) { return '<button class="chip" data-act="talent" data-arg="' + x + '" style="cursor:pointer">' + x + '</button>'; }).join('') + bouton('Rechercher', 'talentQ', 'btn-or btn-p') + '</div>' + liste + '</section>';
    return h;
  }

  function pCampagnes() {
    var offres = [['Mise en avant d’une opportunité', 'Ton appel, ta bourse ou ton offre en tête des Opportunités HSA et dans les alertes envoyées aux membres concernés.', 'Mise en avant d’une opportunité'], ['Article sponsorisé', 'Un article de fond écrit par l’équipe HSA sur ton organisation, diffusé sur le site et les réseaux.', 'Article sponsorisé'], ['Campagne réseaux sociaux', 'Une série de publications HSA (Facebook, LinkedIn, Instagram) autour de ton annonce.', 'Campagne réseaux sociaux'], ['Newsletter HSA', 'Ton annonce dans la lettre envoyée aux membres de la communauté.', 'Newsletter HSA']];
    return '<section class="hero"><p class="eyebrow">Campagnes</p><h1 style="margin-top:6px">Fais connaître tes offres à la communauté scientifique</h1><p class="doux" style="margin-top:6px;max-width:70ch">Chercheurs, doctorants, ingénieurs et décideurs de tout le continent suivent HSA. Choisis le format qui correspond à ton objectif : recruter, trouver des candidats à un appel, faire connaître un produit ou une formation.</p></section>'
      + '<div class="cartes-off">' + offres.map(function (o) { return '<section class="carte" style="display:flex;flex-direction:column;gap:8px"><p class="t" style="font-weight:700;font-size:16px">' + esc(o[0]) + '</p><p class="doux" style="font-size:14px;flex:1">' + esc(o[1]) + '</p>' + lienBtn('Demander un devis', devis(o[2]), 'btn-or btn-p') + '</section>'; }).join('') + '</div>';
  }
  function pPartenariats() {
    var types = [['Partenariat de recherche', 'Co-construire un projet avec des laboratoires et chercheurs du réseau.'], ['Programme de valorisation', 'Accompagner des chercheurs pour transformer leurs résultats en solutions.'], ['Mécénat et prix', 'Créer un prix, une bourse ou un concours à votre nom.'], ['Partenariat événementiel', 'Co-organiser une conférence, un hackathon ou un Scirathon HSA.']];
    return carte('Partenariats', 'Construire avec HSA et son réseau', '<div class="k3" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">' + types.map(function (t) { return '<div class="carte" style="padding:16px;background:var(--champ)"><p class="t" style="font-weight:700">' + esc(t[0]) + '</p><p class="faible" style="font-size:13px;margin:4px 0 12px">' + esc(t[1]) + '</p>' + lienBtn('Proposer', devis(t[0]), 'btn-v btn-p') + '</div>'; }).join('') + '</div>');
  }
  function pAbonnement() {
    var s = D.solutions || {};
    var avant = ['Page organisation complète, référencée sur Google', 'Offres d’emploi et opportunités illimitées', 'Accès au vivier de talents et mise en relation', 'Statistiques détaillées et score de visibilité', 'Mise en avant prioritaire dans les alertes membres'];
    return carte('Abonnement', s.actif ? 'Solutions HSA ' + (s.formule || '') + ' active' : 'Solutions HSA', (s.actif ? '<p class="doux">Formule ' + esc(s.formule || '') + (s.fin ? ', jusqu’au ' + esc(dateFr(s.fin)) : '') + '.</p>' : '<p class="doux" style="font-size:14px">Passe à Solutions HSA pour donner toute sa portée à ton organisation.</p>') + '<ul style="margin:14px 0;padding-left:18px;display:grid;gap:6px;font-size:14px">' + avant.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>', lienBtn(s.actif ? 'Gérer mon abonnement' : 'Voir les formules', s.actif ? SITE + '/plans-pricing' : SITE + '/entreprises', 'btn-or'))
      + ((D.recus || []).length ? carte('Paiements', 'Mes reçus', D.recus.map(function (r) { return '<div class="ligne"><div class="vig">' + svg(I.abo) + '</div><div style="flex:1;min-width:0"><p class="t">' + esc(r.offre || 'Reçu') + '</p><p class="m">' + esc(dateFr(r.date)) + ' · ' + fmt(r.montant) + ' FCFA</p></div>' + (r.url ? lienBtn('Reçu', r.url, 'btn-v btn-p') : '') + '</div>'; }).join('')) : '');
  }
  function pEquipe(o) {
    var g = (o.gestionnaires || []);
    return carte('Équipe et accès', 'Qui peut gérer ' + o.nom, g.map(function (e) { return '<div class="ligne"><div class="vig">' + esc(ini(e)) + '</div><div style="flex:1;min-width:0"><p class="t">' + esc(e) + '</p><p class="m">Gestionnaire</p></div></div>'; }).join('') || vide('Aucun gestionnaire enregistré.'))
      + carte('Ajouter', 'Inviter un collègue', '<p class="doux" style="font-size:14px">Ajoute l’adresse e-mail de connexion HSA d’un collègue : il verra cet espace dès sa prochaine connexion.</p><div class="form-art"><label class="champ">Adresse e-mail<input type="email" data-f="gEmail" value="' + esc(F.gEmail || '') + '"></label><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + bouton(S.envoi ? 'Ajout…' : 'Ajouter comme gestionnaire', 'addG', 'btn-or') + (S.msg ? '<span class="art-msg">' + esc(S.msg) + '</span>' : '') + (S.err ? '<span class="art-msg err">' + esc(S.err) + '</span>' : '') + '</div></div>');
  }
  function pParametres() {
    var p = Object.assign({ orgAlertes: true, orgHebdo: true }, D.prefs || {});
    var regl = [['orgAlertes', 'Alertes de relecture', 'Un e-mail quand HSA publie ou commente un de tes contenus.'], ['orgHebdo', 'Bilan hebdomadaire', 'Chaque lundi, la visibilité de ton organisation sur HSA.']];
    return '<div class="g2e">' + carte('Compte', 'Mes informations', '<div style="display:grid;gap:12px"><label class="champ">Nom<input type="text" value="' + esc((D.membre || {}).nom || '') + '" readonly></label><label class="champ">E-mail de connexion<input type="text" value="' + esc((D.membre || {}).email || '') + '" readonly></label><div style="display:flex;gap:8px;flex-wrap:wrap">' + lienBtn('Mon espace membre', SITE + '/mon-espace', 'btn-or') + lienBtn('Compte et mot de passe', SITE + '/parametres-de-compte/my/my-account') + '</div></div>')
      + '<section class="carte"><div class="tete"><div><p class="eyebrow">Préférences</p><h2>Apparence et alertes</h2></div><span class="faible" style="font-size:13px">' + esc(S.msg || '') + '</span></div><div class="toggle" style="border-top:0"><div><p style="font-weight:600;font-size:14px">Apparence</p><p class="faible" style="font-size:12px">Mode clair ou sombre, gardé pour tes prochaines visites.</p></div><div class="onglets" role="group" aria-label="Apparence"><button class="' + (S.theme === 'clair' ? 'on' : '') + '" data-act="theme" data-arg="clair">Clair</button><button class="' + (S.theme !== 'clair' ? 'on' : '') + '" data-act="theme" data-arg="sombre">Sombre</button></div></div>'
      + regl.map(function (r) { var on = p[r[0]] !== false; return '<div class="toggle"><div><p style="font-weight:600;font-size:14px">' + esc(r[1]) + '</p><p class="faible" style="font-size:12px">' + esc(r[2]) + '</p></div><button class="' + (on ? 'on' : '') + '" aria-label="' + esc(r[1]) + '" aria-pressed="' + on + '" data-act="pref" data-arg="' + r[0] + '"><span></span></button></div>'; }).join('') + '</section></div>';
  }
  function pSuggestions() {
    return carte('Suggestions', 'Des idées pour améliorer l’espace organisation', '<p class="doux" style="font-size:14px;max-width:64ch">Une fonction te manque pour recruter, faire connaître tes offres ou suivre ta visibilité ? Propose-la : l’équipe HSA lit chaque idée.</p><div style="margin-top:14px">' + lienBtn('Proposer une idée', devis('Suggestion pour l’espace organisation'), 'btn-or') + '</div>');
  }

  // ---------- Écrans sans organisation ----------
  function pSansOrg() {
    var r = S.rev;
    var res = r === 'charge' ? vide('Recherche…') : r && r.length ? r.map(function (x) { return '<div class="ligne"><div class="vig">' + esc(ini(x.nom)) + '</div><div style="flex:1;min-width:0"><p class="t">' + esc(x.nom) + '</p><p class="m">' + esc([x.type, x.lieu].filter(Boolean).join(' · ')) + '</p></div><a class="btn btn-or btn-p" href="' + SITE + '/revendiquer-une-organisation?fiche=' + encodeURIComponent(x.id) + '">Revendiquer</a></div>'; }).join('') : r ? vide('Aucune fiche trouvée. Tu peux créer la tienne.') : '';
    var att = (D.enAttente || []).map(function (x) { return '<div class="bandeau"><span class="pill p-in">En cours</span><p>Ta revendication de « ' + esc(x.nom) + ' » est en cours de vérification par l’équipe HSA. Tu auras accès à cet espace dès sa validation.</p></div>'; }).join('');
    return att + '<section class="hero"><p class="eyebrow">Espace organisation</p><h1 style="margin-top:6px">Donne de la visibilité à ton <em>organisation</em>.</h1><p class="doux" style="margin-top:6px;max-width:70ch">Entreprise, université, laboratoire, ONG ou fonds : gère ta page, recrute, publie tes opportunités et suis ta visibilité dans l’écosystème scientifique africain.</p></section>'
      + '<div class="g2e">' + carte('Étape 1', 'Ton organisation est déjà dans l’annuaire ?', '<p class="doux" style="font-size:14px">Des centaines d’universités, laboratoires, entreprises et fonds sont déjà référencés. Cherche ta fiche et revendique-la.</p><div class="rech"><input type="search" data-f="revq" placeholder="Nom de l’organisation" value="' + esc(F.revq || '') + '"></div><div style="margin-top:10px">' + bouton('Chercher', 'revQ', 'btn-or btn-p') + '</div><div style="margin-top:10px">' + res + '</div>')
      + (S.demOk ? carte('Merci', 'Demande envoyée', '<p class="doux" style="font-size:14px">L’équipe HSA vérifie ton lien avec l’organisation puis active ton accès sous 48 heures. Tu recevras un e-mail de confirmation.</p>')
        : carte('Sinon', 'Ajouter ou lier mon organisation', '<div class="form-art" style="margin-top:0">' + DEMANDE.map(function (c) { return champ(c, F['d_' + c[0]], 'd_'); }).join('') + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + bouton(S.envoi ? 'Envoi…' : 'Envoyer ma demande', 'demande', 'btn-or') + (S.err ? '<span class="art-msg err">' + esc(S.err) + '</span>' : '') + '</div></div>')) + '</div>';
  }
  var DEMANDE = [['demande', 'Ta demande', 'select', ['Ajouter mon organisation à l’annuaire', 'Lier mon compte à mon organisation', 'Mettre à jour le logo et les informations']], ['organisation', 'Nom exact de l’organisation', 'text'], ['type', 'Type d’organisation', 'select', ['Université / école', 'Institut / centre de recherche', 'Laboratoire', 'ONG / association', 'Entreprise / start-up', 'Fonds / bailleur', 'Institution publique', 'Média', 'Autre']], ['fonction', 'Ta fonction dans l’organisation', 'text'], ['telephone', 'Téléphone / WhatsApp', 'text'], ['emailOfficiel', 'E-mail officiel de l’organisation', 'email'], ['site', 'Site web ou page officielle', 'url'], ['localisation', 'Ville, pays', 'text'], ['description', 'Description courte (2 à 3 phrases)', 'textarea']];

  // ---------- Squelette ----------
  function pVerrou() {
    var av = ['Page professionnelle dans l’annuaire des organisations', 'Publication de vos offres d’emploi, bourses et opportunités', 'Actualités, projets et événements relayés par HSA', 'Recherche de talents parmi les chercheurs HSA', 'Statistiques et rapport mensuel de visibilité', 'Assistance 24h/24, 7j/7'];
    var formule = function (nom, prix, per, note, top) { return '<div class="carte" style="display:grid;gap:10px;align-content:start' + (top ? ';border:2px solid #F0B323' : '') + '">' + (top ? '<span class="pill p-ok" style="justify-self:start">Le plus avantageux</span>' : '') + '<p class="t" style="font:800 18px \'Bricolage Grotesque\'">' + nom + '</p><p style="font:800 26px \'Bricolage Grotesque\';margin:0">' + prix + ' <small class="doux" style="font-family:inherit;font-size:14px;font-weight:500">' + per + '</small></p><p class="doux" style="font-size:13px;margin:0">' + note + '</p><a class="btn ' + (top ? 'btn-or' : 'btn-v') + '" style="justify-content:center" href="' + SITE + '/plans-pricing" target="_top">Choisir cette formule</a></div>'; };
    return '<div class="hsa clair"><div class="main" style="min-height:100vh"><main class="contenu" style="max-width:920px;margin:0 auto;padding:28px 18px">'
      + '<section class="hero"><div><p class="doux" style="font-weight:600;letter-spacing:.04em;text-transform:uppercase;font-size:12px;margin:0 0 6px">Espace organisation</p><h1 style="margin:0 0 8px">Réservé aux organisations abonnées à <em>Solutions HSA</em>.</h1><p>Bonjour ' + esc((D.membre || {}).nom || '') + '. Cet espace permet aux entreprises, ONG, institutions et laboratoires de valoriser leurs offres, recruter et gagner en visibilité dans l’écosystème HSA. Il s’ouvre dès que ton abonnement est actif.</p></div></section>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-top:18px">' + formule('Solutions HSA – Mensuel', '10 000 FCFA', '/ mois', 'Sans engagement, résiliable à tout moment.', false) + formule('Solutions HSA – Annuel', '100 000 FCFA', '/ an', 'Soit environ 8 300 FCFA par mois.', true) + '</div>'
      + '<section class="carte" style="margin-top:18px"><p class="t" style="font:700 16px \'Bricolage Grotesque\';margin:0 0 10px">Ce que débloque l’abonnement</p>' + av.map(function (a) { return '<div class="ligne"><div class="vig">' + svg('M5 12l5 5L20 7', 2.2) + '</div><p class="t" style="flex:1;font-weight:500">' + a + '</p></div>'; }).join('') + '</section>'
      + '<p class="doux" style="text-align:center;font-size:13px;margin-top:18px">Déjà abonné ? Le paiement peut prendre quelques minutes à être confirmé. Une question : <a href="' + SITE + '/devis?service=Organisation" target="_top">écris-nous</a>. <a href="' + SITE + '/mon-espace" target="_top">Retour à Mon espace</a></p>'
      + '</main></div></div>';
  }
  function rendre() {
    var app = document.getElementById('app');
    if (!D) { app.innerHTML = '<div class="hsa clair"><div class="main" style="display:grid;place-items:center;min-height:100vh"><p class="doux">Chargement de ton espace organisation…</p></div></div>'; return; }
    if (D.type === 'erreur') { app.innerHTML = '<div class="hsa clair"><div class="main" style="display:grid;place-items:center;min-height:100vh;padding:20px"><section class="carte" style="max-width:480px"><h2>Oups</h2><p class="doux" style="margin-top:8px">' + esc(D.message) + '</p></section></div></div>'; return; }
    if (D.verrou) { app.innerHTML = pVerrou(); return; }
    var o = org(), sans = !o;
    var page = sans ? 'sans' : (NOMS[S.page] ? S.page : 'accueil');
    var nav = MENU.map(function (g) { return '<div class="groupe">' + esc(g.nom) + '</div>' + g.items.map(function (it) { var n = TYPES[it[0]] ? contenus(it[0]).length : 0; return '<button class="nav ' + (page === it[0] ? 'actif' : '') + '" data-act="page" data-arg="' + it[0] + '"' + (sans ? ' disabled style="opacity:.45"' : '') + '>' + svg(I[it[2]]) + '<span>' + esc(it[1]) + '</span>' + (n ? '<span class="pastille">' + n + '</span>' : '') + '</button>'; }).join(''); }).join('');
    var choixOrg = D.orgs && D.orgs.length > 1 ? '<label class="champ" style="padding:0 8px 8px"><select data-act-change="org">' + D.orgs.map(function (x, i) { return '<option value="' + i + '"' + (i === S.org ? ' selected' : '') + '>' + esc(x.nom) + '</option>'; }).join('') + '</select></label>' : '';
    var corps = sans ? pSansOrg() : ({ accueil: pAccueil, stats: pStats, presse: pPresse, page: pPage, candidatures: pCandidatures, talents: pTalents, campagnes: pCampagnes, partenariats: pPartenariats, abonnement: pAbonnement, equipe: pEquipe, parametres: pParametres, suggestions: pSuggestions }[page] || function () { return pContenus(page); })(o);
    if (D.adminSansAbo && o && !D.apercu) corps = '<div class="bandeau"><span class="pill p-at">Accès administrateur</span><p>Cet espace est réservé aux organisations abonnées à Solutions HSA. Tu le vois en tant qu’administrateur ; un membre sans abonnement voit l’écran d’abonnement.</p></div>' + corps;
    if (D.apercu && o) corps = '<div class="bandeau"><span class="pill p-at">Aperçu administrateur</span><p>Tu n’es gestionnaire d’aucune organisation : cet aperçu montre l’espace avec la fiche « ' + esc(o.nom) + ' ». Les enregistrements sont désactivés.</p></div>' + corps;
    var lanceur = S.lanceur ? '<div class="lanceur" role="dialog" aria-label="Outils">' + LANCEUR.map(function (sec) { return '<h3>' + esc(sec.nom) + '</h3><div class="tuiles">' + sec.items.map(function (t) { return '<button class="tuile" data-act="tuile" data-arg="' + t[0] + '"><i>' + svg(I[t[2]]) + '</i>' + esc(t[1]) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' : '';
    var logo = o && o.logo ? '<img class="logo-m" src="' + esc(o.logo) + '" alt="" width="36" height="36" style="object-fit:cover;padding:0;background:#fff">' : '<img class="logo-m" src="' + (window.__LOGO || '') + '" alt="HSA" width="36" height="36" style="object-fit:cover;padding:0">';
    app.innerHTML = '<div class="hsa ' + (S.theme === 'clair' ? 'clair' : '') + '">'
      + (S.menu ? '<button class="voile" aria-label="Fermer le menu" data-act="fermer"></button>' : '') + (S.lanceur ? '<button class="voile" style="background:transparent;z-index:15" aria-label="Fermer les raccourcis" data-act="fermer"></button>' : '')
      + '<aside class="side ' + (S.menu ? 'ouvert' : '') + '" aria-label="Menu de l’espace organisation"><div class="logo">' + logo + '<div><b>Espace organisation</b><span>' + esc(o ? o.nom : 'Hub Scientifique Africain') + '</span></div></div>' + choixOrg + nav + '</aside>'
      + '<div class="main"><header class="top"><button class="ib burger" aria-label="Ouvrir le menu" data-act="menu">' + svg('M4 6h16M4 12h16M4 18h16', 2) + '</button><div class="titre"><small>Espace organisation</small><b>' + esc(sans ? 'Bienvenue' : NOMS[page]) + '</b></div>'
      + '<button class="ib" aria-label="' + (S.theme === 'clair' ? 'Passer en mode sombre' : 'Passer en mode clair') + '" data-act="theme" data-arg="' + (S.theme === 'clair' ? 'sombre' : 'clair') + '">' + svg(S.theme === 'clair' ? 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' : 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4') + '</button>'
      + (sans ? '' : '<button class="creer" data-act="form" data-arg="emploi" aria-label="Publier une offre">' + svg('M12 5v14M5 12h14', 2.2) + '<span class="lib">Publier une offre</span></button>')
      + '<button class="ib ' + (S.lanceur ? 'on' : '') + '" aria-label="Outils de l’organisation" aria-expanded="' + S.lanceur + '" data-act="lanceur"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="5" r="2"></circle><circle cx="12" cy="5" r="2"></circle><circle cx="19" cy="5" r="2"></circle><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle><circle cx="5" cy="19" r="2"></circle><circle cx="12" cy="19" r="2"></circle><circle cx="19" cy="19" r="2"></circle></svg></button>'
      + '<a class="ib" href="' + SITE + '/mon-espace" aria-label="Mon espace membre" title="Mon espace membre">' + svg(I.membre) + '</a><div class="avatar" aria-hidden="true">' + esc(ini((D.membre || {}).nom)) + '</div>' + lanceur + '</header>'
      + '<main class="contenu">' + corps + '</main></div></div>';
    if (S.envoi === false) {}
  }

  // ---------- Images ----------
  function compresser(file, max) {
    return new Promise(function (ok, ko) {
      var r = new FileReader();
      r.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, max / Math.max(im.width, im.height)); var c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.85)); }; im.onerror = ko; im.src = r.result; };
      r.onerror = ko; r.readAsDataURL(file);
    });
  }

  // ---------- Actions ----------
  function lireChamps(pre, liste) { var d = {}; liste.forEach(function (c) { var v = F[pre + c[0]]; if (v != null) d[c[0]] = String(v).trim(); }); return d; }
  function changerPage(p) {
    F = {}; IMG = {};
    S.page = p; S.menu = false; S.lanceur = false; S.msg = ''; S.err = ''; S.form = null;
    rendre(); try { window.scrollTo(0, 0); } catch (e) {}
  }
  function ouvrirForm(type, item) {
    F = {}; IMG = {};
    if (item) { var d = item.data || {}; F.c_titre = item.titre; TYPES[type].champs.forEach(function (c) { if (c[0] !== 'titre' && d[c[0]] != null) F['c_' + c[0]] = d[c[0]]; }); }
    S.page = type; S.form = { type: type, item: item || null }; S.menu = false; S.lanceur = false; S.msg = ''; S.err = '';
    rendre(); try { window.scrollTo(0, 0); } catch (e) {}
  }
  var ACTIONS = {
    page: function (a) { changerPage(a); },
    menu: function () { set({ menu: !S.menu, lanceur: false }); },
    lanceur: function () { set({ lanceur: !S.lanceur, menu: false }); },
    fermer: function () { set({ menu: false, lanceur: false }); },
    theme: function (a) { try { localStorage.setItem('hsa-theme-org', a); } catch (e) {} set({ theme: a }); },
    tuile: function (a) { if (a === 'voir') { var o = org(); if (o && o.url) go(o.url); return; } if (a === 'membre') { go(SITE + '/mon-espace'); return; } if (TYPES[a]) ouvrirForm(a); else changerPage(a); },
    form: function (a) { ouvrirForm(a); },
    fermerForm: function () { F = {}; IMG = {}; set({ form: null, err: '' }); },
    edit: function (id) { var c = contenus().find(function (x) { return x.id === id; }); if (c) ouvrirForm(c.type, c); },
    suppr: function (id) {
      var o = org(), c = contenus().find(function (x) { return x.id === id; }); if (!c) return;
      if (D.apercu) { set({ err: 'Aperçu : enregistrement désactivé.' }); return; }
      rpc('orgContenu', { orgId: o.id, action: 'retirer', id: id }).then(function () { o.contenus = o.contenus.filter(function (x) { return x.id !== id; }); set({ msg: 'Élément retiré.' }); }).catch(function (e) { set({ err: e.message }); });
    },
    saveContenu: function (id) {
      var o = org(), type = S.form.type, T = TYPES[type];
      var d = lireChamps('c_', T.champs);
      var manque = T.champs.filter(function (c) { return c[3] && c[2] !== 'image' && !d[c[0]] && !(id && c[0] === 'titre'); }).map(function (c) { return c[1]; });
      if (manque.length) { set({ err: 'À compléter : ' + manque.join(', ') + '.' }); return; }
      if (D.apercu) { set({ err: 'Aperçu : enregistrement désactivé.' }); return; }
      var titre = d.titre; delete d.titre;
      var imgs = {}; T.champs.forEach(function (c) { if (c[2] === 'image' && IMG['c_' + c[0]]) imgs[c[0]] = IMG['c_' + c[0]]; });
      set({ envoi: true, err: '' });
      rpc('orgContenu', { orgId: o.id, action: id ? 'modifier' : 'ajouter', id: id || null, type: type, titre: titre, data: d, images: imgs }).then(function (r) {
        o.contenus = (o.contenus || []).filter(function (x) { return x.id !== r.id; }); o.contenus.unshift(r);
        F = {}; IMG = {}; set({ envoi: false, form: null, msg: id ? 'Modification enregistrée. L’équipe HSA la relit.' : 'Merci ! L’équipe HSA relit ton contenu et le diffuse sous 48 heures.' });
      }).catch(function (e) { set({ envoi: false, err: e.message }); });
    },
    savePage: function () {
      var o = org(); var d = lireChamps('p_', CHAMPS_PAGE);
      if (D.apercu) { set({ err: 'Aperçu : enregistrement désactivé.' }); return; }
      if (IMG.p_logo) d.logo = IMG.p_logo; if (IMG.p_couverture) d.couverture = IMG.p_couverture;
      if (!Object.keys(d).length) { set({ msg: 'Rien à enregistrer.', err: '' }); return; }
      set({ envoi: true, msg: '', err: '' });
      rpc('orgSave', { orgId: o.id, champs: d }).then(function (r) { Object.assign(o, r || {}); F = {}; IMG = {}; set({ envoi: false, msg: 'Page mise à jour.' }); }).catch(function (e) { set({ envoi: false, err: e.message }); });
    },
    addG: function () {
      var o = org(), e = String(F.gEmail || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) { set({ err: 'Adresse e-mail invalide.', msg: '' }); return; }
      if (D.apercu) { set({ err: 'Aperçu : enregistrement désactivé.' }); return; }
      set({ envoi: true, err: '' });
      rpc('orgGestionnaire', { orgId: o.id, email: e }).then(function (r) { o.gestionnaires = r; F.gEmail = ''; set({ envoi: false, msg: 'Gestionnaire ajouté.' }); }).catch(function (x) { set({ envoi: false, err: x.message }); });
    },
    pref: function (k) {
      D.prefs = D.prefs || {}; var p = Object.assign({ orgAlertes: true, orgHebdo: true }, D.prefs); D.prefs[k] = !(p[k] !== false);
      set({ msg: 'Enregistrement…' });
      var o = {}; o[k] = D.prefs[k];
      rpc('prefs', o).then(function () { set({ msg: 'Enregistré' }); }).catch(function () { set({ msg: 'Non enregistré, réessaie.' }); });
    },
    talent: function (q) { S.tq = q; ACTIONS.talentQ(); },
    talentQ: function () {
      var q = String(F.tq != null ? F.tq : S.tq || '').trim(); S.tq = q; if (q.length < 2) return;
      set({ talents: 'charge' });
      rpc('orgTalents', q).then(function (r) { set({ talents: r || [] }); }).catch(function () { set({ talents: [] }); });
    },
    demande: function () {
      var d = lireChamps('d_', DEMANDE);
      if (!d.demande || !d.organisation || !d.telephone || !d.fonction) { set({ err: 'À compléter : demande, nom de l’organisation, fonction et téléphone.' }); return; }
      set({ envoi: true, err: '' });
      rpc('orgDemande', d).then(function () { F = {}; set({ envoi: false, demOk: true }); }).catch(function (e) { set({ envoi: false, err: e.message }); });
    },
    revQ: function () {
      var q = String(F.revq || '').trim(); if (q.length < 2) return;
      set({ rev: 'charge' });
      rpc('orgs', q).then(function (r) { set({ rev: r || [] }); }).catch(function () { set({ rev: [] }); });
    }
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b || b.disabled) return;
    var f = ACTIONS[b.getAttribute('data-act')]; if (!f) return;
    e.preventDefault(); f(b.getAttribute('data-arg'));
  });
  document.addEventListener('input', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-f'); if (k) F[k] = e.target.value; });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute('data-f')) F[t.getAttribute('data-f')] = t.value;
    if (t.getAttribute('data-act-change') === 'org') { S.org = +t.value || 0; changerPage('accueil'); }
    var im = t.getAttribute('data-img');
    if (im && t.files && t.files[0]) {
      var ok = document.querySelector('[data-imgok="' + im + '"]'); if (ok) ok.textContent = 'Préparation…';
      compresser(t.files[0], 1600).then(function (u) { IMG[im] = u; if (ok) ok.textContent = 'Image prête'; }).catch(function () { if (ok) ok.textContent = 'Image illisible'; });
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.getAttribute) { var k = e.target.getAttribute('data-f'); if (k === 'tq') { F.tq = e.target.value; ACTIONS.talentQ(); } if (k === 'revq') { F.revq = e.target.value; ACTIONS.revQ(); } }
    if (e.key === 'Escape' && (S.menu || S.lanceur)) set({ menu: false, lanceur: false });
  });

  window.addEventListener('message', function (e) {
    var x = e.data; if (!x || !x.type || x.type === 'rpc') return;
    if (x.type === 'organisation' || x.type === 'erreur') { D = x; if (x.page) S.page = x.page; rendre(); }
  });
  window.__orgDonnees = function (x) { D = x; rendre(); };
  rendre();
  if (window.__hsaClic) window.__hsaClic();
  try { window.parent.postMessage({ action: 'ready' }, '*'); } catch (e) {}
})();
