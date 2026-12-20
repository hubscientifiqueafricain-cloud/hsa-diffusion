// Rend une vignette 1200 x 900 par employeur : son logo centré sur fond blanc, ou, à défaut,
// Zone utile : carré central de 780 px, car la carte ordinateur recadre la vignette en carré.
// son nom en toutes lettres (jamais de faux logo). node logos.js <entrees.json> <dossier sortie>
// entrees.json : [{cle, nom, fichier_logo|null}] ; fichier_logo = image déjà téléchargée.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [entrees, out] = process.argv.slice(2);
const FONTS = '/mnt/project-files/base-connaissances-youtube/outils/pdf-hsa/fonts/';
const css = fs.readFileSync(FONTS + 'fonts.css', 'utf8').replace(/url\('([^']+)'\)/g, (m, f) =>
  `url('data:font/woff2;base64,${fs.readFileSync(FONTS + f).toString('base64')}')`);
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mime = f => ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' }[path.extname(f).toLowerCase()] || 'image/png');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const liste = JSON.parse(fs.readFileSync(entrees));
  for (const e of liste) {
    let corps;
    if (e.fichier_logo) {
      const src = `data:${mime(e.fichier_logo)};base64,${fs.readFileSync(e.fichier_logo).toString('base64')}`;
      corps = `<img src="${src}" style="max-width:780px;max-height:560px;object-fit:contain">`;
    } else {
      corps = `<div id="nom" style="width:780px;text-align:center;font:800 190px 'Bricolage Grotesque';line-height:1.2;color:#2a1608;overflow-wrap:normal">${esc(e.nom)}</div>
               <div style="width:180px;height:16px;border-radius:8px;background:#f5b800;margin-top:44px"></div>`;
    }
    await p.setContent(`<html><head><style>${css} html,body{margin:0}</style></head><body>
      <div style="width:1200px;height:900px;background:#f7f3ec;display:flex;flex-direction:column;align-items:center;justify-content:center">${corps}</div></body></html>`);
    await p.evaluate(() => document.fonts.ready);
    // Taille de police ajustée : le nom tient sur 3 lignes au plus, sans mot coupé.
    await p.evaluate(() => {
      const el = document.getElementById('nom');
      if (!el) return;
      let t = 190;
      const tropGrand = () => {
        const r = document.createRange(); r.selectNodeContents(el);
        const largeur = Math.max(...[...r.getClientRects()].map(x => x.width));
        return largeur > 780 || el.scrollWidth > 780 || el.offsetHeight > 3 * t * 1.2 + 2 || el.offsetHeight > 560;
      };
      while (t > 40 && tropGrand()) { t -= 6; el.style.fontSize = t + 'px'; }
    });
    await p.waitForFunction(() => [...document.images].every(i => i.complete));
    await p.screenshot({ path: path.join(out, e.cle + '.jpg'), type: 'jpeg', quality: 88 });
  }
  await b.close();
  console.log(liste.length, 'vignettes');
})();
