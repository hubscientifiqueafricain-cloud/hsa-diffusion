#!/usr/bin/env python3
# Construit la page HTML de l'espace organisation (élément HTML intégré Wix #html1).
import pathlib, sys
D = pathlib.Path(__file__).parent
css = (D / 'style.css').read_text()
app = (D / 'app.js').read_text()
fav = pathlib.Path(sys.argv[1]).read_text().strip() if len(sys.argv) > 1 else ''
extra = '''
.nav[disabled]{cursor:default}
.lien-t{color:var(--texte);text-decoration:none}.lien-t:hover{color:var(--ort)}
.ligne .btn-p{flex:none}
.form-art input[type=file]{padding:9px}
.hsa.clair .rech input{border-color:rgba(60,35,10,.16)}
.vgn .img{z-index:0}
@media (max-width:600px){.ligne{flex-wrap:wrap}.ligne>div[style*="flex:1"]{flex-basis:calc(100% - 60px)!important}}
'''
pont = r'''
(function () {
  var SITE = "https://www.hubscientifiqueafricain.com";
  window.__LOGO = "''' + ('data:image/png;base64,' + fav if fav and not fav.startswith('data:') else fav) + r'''";
  window.__hsaGo = function (url) {
    try { window.parent.postMessage({ action: "go", url: url }, "*"); } catch (e) {}
    setTimeout(function () { try { window.top.location.href = url; } catch (e) {} }, 2500);
  };
  var attente = {}, num = 0;
  window.__hsaRpc = function (fn, args) {
    return new Promise(function (ok, ko) {
      var id = "r" + (++num) + "_" + Date.now();
      attente[id] = { ok: ok, ko: ko };
      setTimeout(function () { if (attente[id]) { delete attente[id]; ko(new Error("Le site ne répond pas. Réessaie dans un instant.")); } }, 60000);
      try { window.parent.postMessage({ action: "rpc", id: id, fn: fn, args: args }, "*"); } catch (e) { delete attente[id]; ko(e); }
    });
  };
  window.addEventListener("message", function (e) {
    var x = e.data; if (!x || x.type !== "rpc" || !attente[x.id]) return;
    var a = attente[x.id]; delete attente[x.id];
    if (x.ok) a.ok(x.r); else a.ko(new Error(x.err || "Erreur"));
  });
  window.__hsaClic = function () {
    if (window.__hsaClicPose) return; window.__hsaClicPose = true;
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var h = a.getAttribute("href") || "";
      if (/^https?:\/\/(www\.)?hubscientifiqueafricain\.com/i.test(h)) { e.preventDefault(); window.__hsaGo(h); }
      else if (/^https?:/i.test(h)) { e.preventDefault(); window.open(h, "_blank", "noopener"); }
    }, true);
  };
})();
'''
html = '''<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Espace organisation HSA</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&amp;family=Plus+Jakarta+Sans:wght@400;500;600;700&amp;display=swap">
<style>''' + css + extra + '''</style></head>
<body><div id="app"></div>
<script>''' + pont + '''</script>
<script>''' + app + '''</script>
</body></html>'''
for w in ['vendre', 'vente', 'client', 'commercial', 'prospect']:
    import re
    for m in re.finditer(r'.{0,40}\b' + w + r'\w*.{0,30}', app, re.I):
        print('MOT INTERDIT ?', m.group(0))
out = D / 'espace-organisation-WIX.html'
out.write_text(html)
print('ok', len(html))
