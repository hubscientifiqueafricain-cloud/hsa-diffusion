// Rend un visuel par famille de métiers (1200 x 900) : node visuels.js <dossier sortie>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const out = process.argv[2];
const FONTS = '/mnt/project-files/base-connaissances-youtube/outils/pdf-hsa/fonts/';
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'visuels/logo-hsa.png')).toString('base64');
const fam = JSON.parse(fs.readFileSync(path.join(__dirname, 'visuels/familles.json')));
const css = fs.readFileSync(FONTS + 'fonts.css', 'utf8').replace(/url\('([^']+)'\)/g, (m, f) => `url('data:font/woff2;base64,${fs.readFileSync(FONTS + f).toString('base64')}')`);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  for (const [cle, lib, coul] of fam) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}
    body{margin:0;width:1200px;height:900px;background:#1E0E00;font-family:'Plus Jakarta Sans';color:#fff;position:relative;overflow:hidden}
    .bande{position:absolute;left:0;top:0;bottom:0;width:28px;background:${coul}}
    .rond{position:absolute;right:-180px;top:-180px;width:620px;height:620px;border-radius:50%;background:${coul};opacity:.16}
    .rond2{position:absolute;right:120px;bottom:-260px;width:520px;height:520px;border-radius:50%;border:40px solid #E8A317;opacity:.10}
    .k{position:absolute;left:96px;top:120px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;font-size:34px;color:#E8A317}
    .t{position:absolute;left:96px;top:200px;right:120px;font-family:'Bricolage Grotesque';font-weight:800;font-size:96px;line-height:1.02}
    .p{position:absolute;left:96px;bottom:110px;font-size:40px;font-weight:700;display:flex;align-items:center;gap:20px}
    .p span{display:inline-block;width:18px;height:18px;border-radius:50%;background:${coul}}
    .logo{position:absolute;right:80px;bottom:80px;width:170px;height:170px;border-radius:24px;overflow:hidden}
    .logo img{width:100%;height:100%;object-fit:contain}
    </style></head><body><div class="bande"></div><div class="rond"></div><div class="rond2"></div>
    <div class="k">Offre d'emploi</div><div class="t">${lib}</div>
    <div class="p"><span></span>Côte d'Ivoire</div><div class="logo"><img src="${logo}"></div></body></html>`;
    await p.setContent(html);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(out, `emploi-ci-${cle}.jpg`), type: 'jpeg', quality: 90 });
  }
  await b.close();
})();
