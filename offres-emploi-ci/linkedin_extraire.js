// Lecture des posts LinkedIn (recherche de contenus), avec javascript_tool du navigateur intégré,
// compte LinkedIn de l'utilisateur connecté, page :
// https://www.linkedin.com/search/results/content/?keywords=...&datePosted=%22past-24h%22&sortBy=%22date_posted%22
//
// Deux étapes, chacune dans un appel javascript_tool attendu (le navigateur ralentit les minuteurs
// en arrière-plan : un défilement lancé sans attendre ne charge rien). Limite de 45 s par appel.
//
// ÉTAPE 1 — DEFILER : coller le bloc entre « DEBUT DEFILER » et « FIN DEFILER ». Il renvoie
// {n, plat}. Le relancer tant que n augmente (en général 3 à 6 fois), arrêter quand plat >= 3.
//
// ÉTAPE 2 — EXTRAIRE : coller le bloc entre « DEBUT EXTRAIRE » et « FIN EXTRAIRE ». Il renvoie la chaîne
// JSON {n, sansUrn, posts:[{urn, auteur, age, texte}]} ; le résultat, gros, est enregistré par l'outil
// dans un fichier (/tmp/claude-tool-results/...) que linkedin.py sait lire directement.
// Rythme modéré : 3,5 s entre deux défilements, une recherche à la fois.

// ===== DEBUT DEFILER =====
(async () => {
  window.__hsa = window.__hsa || [];
  if (!window.__hsaHook) {
    // Les publications chargées au défilement portent leur URN dans les réponses réseau.
    window.__hsaHook = 1;
    const f0 = window.fetch;
    window.fetch = async function (...a) {
      const r = await f0.apply(this, a);
      try { r.clone().text().then(t => { if (t.includes('reactionState-urn')) window.__hsa.push(t); }); } catch (e) {}
      return r;
    };
  }
  const s = document.getElementById('workspace') || document.scrollingElement;
  const pause = ms => new Promise(r => setTimeout(r, ms));
  window.__plat = window.__plat || 0;
  let avant = document.querySelectorAll('[id^="expanded"]').length;
  for (let i = 0; i < 11 && window.__plat < 3; i++) {
    s.scrollTop = s.scrollHeight;
    await pause(3500);
    const n = document.querySelectorAll('[id^="expanded"]').length;
    window.__plat = n === avant ? window.__plat + 1 : 0;
    avant = n;
  }
  return { n: avant, plat: window.__plat };
})();
// ===== FIN DEFILER =====

// ===== DEBUT EXTRAIRE =====
(async () => {
  const pause = ms => new Promise(r => setTimeout(r, ms));
  for (const b of document.querySelectorAll('button')) {
    if (/^…\s*plus$|^\.\.\.\s*plus$|^voir plus$|^…see more$/i.test(b.innerText.trim())) { try { b.click(); } catch (e) {} }
  }
  await pause(1200);
  // Clé du post -> URN, lue dans l'état de la page (scripts) et dans le HTML.
  const html = document.documentElement.innerHTML + '\n' + window.__hsa.join('\n');
  const carte = {};
  const re = /TranslationState-null([A-Za-z0-9_-]{20,})[\s\S]{0,800}?reactionState-(urn:li:(?:activity|ugcPost|share):\d+)/g;
  let m;
  while ((m = re.exec(html))) if (!carte[m[1]]) carte[m[1]] = m[2];
  const res = [];
  for (const e of document.querySelectorAll('[id^="expanded"]')) {
    const cle = e.id.replace(/^expanded/, '').replace(/FeedType_.*$/, '');
    // Remonter jusqu'au bloc de la publication (celui qui commence par « Post du fil »).
    let p = e;
    while (p && !(p.innerText || '').startsWith('Post du fil')) p = p.parentElement;
    const bloc = p || e.parentElement;
    const t = (bloc.innerText || '').replace(/\u200b/g, '');
    const lignes = t.split('\n').map(x => x.trim()).filter(Boolean);
    const auteur = lignes[1] || '';
    const age = (lignes.find(x => /^\d+\s*(min|h|j|sem|mois)\b/.test(x)) || '').split('•')[0].trim();
    const txt = (bloc.querySelector('[data-testid="expandable-text-box"]') || {}).innerText || t;
    res.push({ urn: carte[cle] || '', auteur, age, texte: txt.replace(/\u200b/g, '').trim() });
  }
  return JSON.stringify({ n: res.length, sansUrn: res.filter(x => !x.urn).length, posts: res });
})();
// ===== FIN EXTRAIRE =====
