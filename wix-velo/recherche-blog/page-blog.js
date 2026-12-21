// Page Blog (/publications) — public/pages/c7i18.js
// 21/12/2026 : recherche + filtres du blog.
// #rechercheBlog : élément personnalisé <recherche-blog-hsa> (public/custom-elements/recherche-blog-hsa.js)
import wixLocationFrontend from 'wix-location-frontend';
import { rechercher } from 'backend/rechercheBlog.web';

$w.onReady(function () {
  const el = $w('#rechercheBlog');
  let numero = 0;
  el.on('recherche', async (event) => {
    const c = event.detail || {};
    if (c.efface) return;
    const moi = ++numero;
    let r;
    try { r = await rechercher(c); } catch (e) { console.error(e); r = { ok: false, total: 0, page: c.page || 0, items: [] }; }
    if (moi !== numero && !(c.page > 0)) return; // une recherche plus récente est partie entre-temps
    r.n = Date.now();
    el.setAttribute('resultats', JSON.stringify(r));
  });
  // lien direct possible : /publications?q=bourse%20master
  const q = (wixLocationFrontend.query || {}).q;
  if (q) el.setAttribute('criteres', JSON.stringify({ q: String(q).slice(0, 120) }));
});
