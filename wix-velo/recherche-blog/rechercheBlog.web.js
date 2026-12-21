// backend/rechercheBlog.web.js — moteur de la recherche du blog HSA (page Blog /publications)
// 21/12/2026. Appelé par le code de la page Blog (élément personnalisé <recherche-blog-hsa>).
// - Opportunités : lit l'index OpportunitesSEO (lots JSON rafraîchis chaque jour par backend/opportunitesSeo.js),
//   déjà classé par niveau, domaine, destination et date limite. Recherche sur titre + extrait, sans accents, tous les mots.
// - Autres rubriques (Publications, Conseils, HSA Magazine...) : collection Blog/Posts, recherche sur le titre.
import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';
import { norm } from 'backend/opportunitesClassement';

const OPT = { suppressAuth: true };
const CAT_OPP = 'dd70f3eb-3515-470c-b425-9be708c28661';
const RUBRIQUES = {
  publications: '17116fd6-d91b-4eba-b407-1aa19ef064e5',
  conseils: '31ee8ef5-e8f1-4081-ba08-17ab15fa91e6',
  magazine: '96ed87c9-0ee6-4583-8141-c8f6cbbeb6dd',
  spotlight: 'ab837d30-010d-4735-a31f-2b0614c52903',
  offres: '0ee0fc41-1d65-4baf-9c0c-e692b1ae29c5'
};
const PAR_PAGE = 20;
const MOTS_VIDES = new Set(['de', 'des', 'du', 'la', 'le', 'les', 'en', 'et', 'a', 'au', 'aux', 'pour', 'un', 'une', 'd', 'l', 'sur', 'dans']);

let cache = null; // { quand, liste }

async function indexOpportunites() {
  if (cache && Date.now() - cache.quand < 10 * 60 * 1000) return cache.liste;
  const res = await wixData.query('OpportunitesSEO').limit(1000).find(OPT);
  const split = s => String(s || '').split(',').filter(Boolean);
  const vus = new Set();
  const liste = [];
  res.items.forEach(o => {
    let lot = [];
    if (o.donnees) { try { lot = JSON.parse(o.donnees); } catch (e) { lot = []; } }
    else lot = [{ t: o.title, l: o.lien, e: o.extrait, n: o.niveaux, d: o.disciplines, p: o.pays, dl: o.dateLimite }];
    lot.forEach(x => {
      if (!x || !x.l || vus.has(x.l)) return;
      vus.add(x.l);
      liste.push({
        titre: x.t || '', lien: x.l, extrait: x.e || '',
        niveaux: split(x.n), domaines: split(x.d), pays: split(x.p),
        dateLimite: x.dl ? new Date(x.dl).getTime() : null,
        _t: norm(x.t), _txt: norm((x.t || '') + ' ' + (x.e || ''))
      });
    });
  });
  cache = { quand: Date.now(), liste };
  return liste;
}

function mots(q) {
  return norm(q).replace(/[^a-z0-9\s'-]/g, ' ').split(/[\s'-]+/).filter(m => m.length > 1 && !MOTS_VIDES.has(m)).slice(0, 8);
}

// pluriels simples : « bourses » trouve « bourse », « masters » trouve « master »
const racine = m => (m.length > 4 && /s$/.test(m) ? m.slice(0, -1) : m);

function chercherOpportunites(liste, c) {
  const ms = mots(c.q).map(racine);
  const maintenant = Date.now();
  let r = liste.filter(o =>
    (!c.ouvertes || !o.dateLimite || o.dateLimite >= maintenant) &&
    (!c.n || o.niveaux.includes(c.n)) &&
    (!c.d || o.domaines.includes(c.d)) &&
    (!c.p || o.pays.includes(c.p)) &&
    (!c.bientot || (o.dateLimite && o.dateLimite >= maintenant && o.dateLimite - maintenant < 31 * 864e5)) &&
    ms.every(m => o._txt.includes(m)));
  const score = o => ms.reduce((s, m) => s + (o._t.includes(m) ? 2 : 1), 0);
  r = r.slice().sort((a, b) => {
    if (ms.length) { const d = score(b) - score(a); if (d) return d; }
    const fa = a.dateLimite && a.dateLimite >= maintenant ? a.dateLimite : 9e15;
    const fb = b.dateLimite && b.dateLimite >= maintenant ? b.dateLimite : 9e15;
    return fa - fb;
  });
  return r.map(o => ({
    type: 'opp', titre: o.titre, lien: o.lien, extrait: o.extrait,
    niveaux: o.niveaux, pays: o.pays, dateLimite: o.dateLimite ? new Date(o.dateLimite).toISOString() : null
  }));
}

function imageWix(uri) {
  const m = String(uri || '').match(/^wix:image:\/\/v1\/([^/]+)\//);
  return m ? 'https://static.wixstatic.com/media/' + m[1] + '/v1/fill/w_240,h_160,al_c,q_80/image.jpg' : (String(uri || '').startsWith('http') ? uri : '');
}

async function chercherArticles(c, categories) {
  const ms = mots(c.q);
  let qy = wixData.query('Blog/Posts').hasSome('categories', categories);
  ms.forEach(m => { qy = qy.contains('title', m); });
  const res = await qy.descending('publishedDate').limit(100).find(OPT);
  return res.items.map(p => ({
    type: 'article', titre: p.title, lien: '/post/' + p.slug, extrait: String(p.excerpt || '').slice(0, 200),
    image: imageWix(p.coverImage), date: p.publishedDate ? new Date(p.publishedDate).toISOString() : null
  }));
}

export const rechercher = webMethod(Permissions.Anyone, async (criteres) => {
  const c = Object.assign({ q: '', rubrique: 'opportunites', n: '', d: '', p: '', ouvertes: true, bientot: false, page: 0 }, criteres || {});
  c.q = String(c.q || '').slice(0, 120);
  const page = Math.max(0, Number(c.page) || 0);
  let resultats = [];
  try {
    if (c.rubrique === 'opportunites') {
      resultats = chercherOpportunites(await indexOpportunites(), c);
    } else if (RUBRIQUES[c.rubrique]) {
      resultats = await chercherArticles(c, [RUBRIQUES[c.rubrique]]);
    } else { // tout le blog
      const [opps, arts] = await Promise.all([
        indexOpportunites().then(l => chercherOpportunites(l, c)),
        (c.n || c.d || c.p || c.bientot) ? Promise.resolve([]) : chercherArticles(c, Object.values(RUBRIQUES))
      ]);
      resultats = opps.concat(arts);
    }
  } catch (e) {
    console.error('rechercheBlog', e);
    return { ok: false, total: 0, page, items: [] };
  }
  return { ok: true, total: resultats.length, page, parPage: PAR_PAGE, items: resultats.slice(page * PAR_PAGE, (page + 1) * PAR_PAGE) };
});
