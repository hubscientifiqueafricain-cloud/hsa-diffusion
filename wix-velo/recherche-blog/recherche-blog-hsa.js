// public/custom-elements/recherche-blog-hsa.js
// Élément personnalisé <recherche-blog-hsa> : barre de recherche + filtres en haut de la page Blog (/publications).
// 21/12/2026. Il n'interroge rien lui-même : il envoie l'événement « recherche » (critères) au code de la page,
// qui appelle backend/rechercheBlog.web.js puis lui renvoie les résultats par l'attribut « resultats » (JSON).

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const NIVEAUX = [['', 'Tous niveaux'], ['L', 'Licence'], ['M', 'Master'], ['D', 'Doctorat'], ['P', 'Postdoc et chercheurs'], ['X', 'Jeunes pros, prix, stages']];
const NOM_NIVEAU = { L: 'Licence', M: 'Master', D: 'Doctorat', P: 'Postdoc', X: 'Programme / prix' };
const DOMAINES = [['', 'Tous domaines'], ['sante', 'Santé'], ['agri', 'Agriculture'], ['envir', 'Environnement et climat'], ['numerique', 'Numérique et IA'], ['ingenierie', 'Ingénierie et sciences'], ['social', 'Sciences sociales et humaines'], ['eco', 'Économie et gestion']];
const PAYS = [['', 'Toutes destinations'], ['Afrique', 'Afrique'], ['Europe', 'Europe (Erasmus, Marie Curie…)'], ['France', 'France'], ['Royaume-Uni', 'Royaume-Uni'], ['Allemagne', 'Allemagne'], ['Belgique', 'Belgique'], ['Pays-Bas', 'Pays-Bas'], ['Suisse', 'Suisse'], ['Italie', 'Italie'], ['Suede', 'Suède'], ['Canada', 'Canada'], ['Etats-Unis', 'États-Unis']];
const NOM_PAYS = { Suede: 'Suède', 'Etats-Unis': 'États-Unis' };
const RUBRIQUES = [['opportunites', 'Opportunités'], ['tout', 'Tout le blog'], ['publications', 'Publications'], ['conseils', 'Conseils'], ['magazine', 'HSA Magazine']];
const RACCOURCIS = [
  ['Bourses de master', { n: 'M' }], ['Doctorat', { n: 'D' }], ['Postdoc', { n: 'P' }],
  ['En Afrique', { p: 'Afrique' }], ['Clôture dans le mois', { bientot: true }]
];

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dateFr = d => `${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
const options = (liste, v) => liste.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');

const CSS = `
.rbh{--nuit:#140701;--brun:#3b1a07;--or:#ffcc00;--cuivre:#c8742a;--creme:#fbf4ea;--papier:#fffdf8;--texte:#2a1305;--doux:#6b5644;--bord:#ead9c4;--alerte:#b45309;
--display:"Bricolage Grotesque","Trebuchet MS",sans-serif;--body:"Plus Jakarta Sans","Segoe UI",Roboto,Arial,sans-serif;
display:block;font-family:var(--body);color:var(--texte);line-height:1.5;font-size:15px;-webkit-font-smoothing:antialiased}
.rbh *{box-sizing:border-box}
.rbh .boite{background:radial-gradient(120% 140% at 0% 0%,#5a2a0c 0%,#2a1104 55%,#140701 100%);border-radius:20px;padding:20px 22px 18px;color:var(--creme)}
.rbh h2{font-family:var(--display);font-weight:800;font-size:22px;line-height:1.2;margin:0 0 4px;color:#fff}
.rbh h2 em{font-style:normal;color:var(--or)}
.rbh .sous{font-size:13.5px;opacity:.85;margin:0 0 14px}
.rbh form{margin:0}
.rbh .ligne{display:flex;gap:8px}
.rbh .champ{flex:1;min-width:0;position:relative}
.rbh .champ svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);opacity:.55}
.rbh input[type=search]{width:100%;height:48px;border-radius:12px;border:0;padding:0 14px 0 42px;font-size:16px;font-family:var(--body);color:var(--texte);background:#fff;outline:none}
.rbh input[type=search]:focus{box-shadow:0 0 0 3px rgba(255,204,0,.55)}
.rbh .go{height:48px;border:0;border-radius:12px;background:var(--or);color:var(--nuit);font-weight:700;font-size:15px;padding:0 20px;cursor:pointer;font-family:var(--body)}
.rbh .go:hover{filter:brightness(.95)}
.rbh .filtres{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}
.rbh select{width:100%;height:40px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:var(--creme);font-family:var(--body);font-size:14px;padding:0 10px;cursor:pointer}
.rbh select option{color:var(--texte);background:#fff}
.rbh select:disabled{opacity:.45;cursor:not-allowed}
.rbh .bas{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
.rbh .puce{border:1px solid rgba(255,255,255,.3);background:transparent;color:var(--creme);border-radius:999px;padding:5px 12px;font-size:13px;cursor:pointer;font-family:var(--body)}
.rbh .puce:hover{border-color:var(--or);color:var(--or)}
.rbh .ouv{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:13px;opacity:.9;cursor:pointer}
.rbh .ouv input{accent-color:#ffcc00;width:16px;height:16px}
.rbh .res{margin-top:16px}
.rbh .entete{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;font-size:14px;color:var(--doux)}
.rbh .entete b{color:var(--texte)}
.rbh .effacer{background:none;border:0;color:var(--cuivre);font-weight:700;cursor:pointer;font-size:14px;font-family:var(--body);padding:4px 0}
.rbh .liste{display:flex;flex-direction:column;gap:10px}
.rbh .carte{background:var(--papier);border:1px solid var(--bord);border-radius:16px;padding:14px 16px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:start;text-decoration:none;color:inherit;transition:box-shadow .15s,border-color .15s}
.rbh .carte:hover{border-color:#dcc3a3;box-shadow:0 6px 18px rgba(59,26,7,.08)}
.rbh .carte.img{grid-template-columns:96px minmax(0,1fr)}
.rbh .carte img{width:96px;height:64px;object-fit:cover;border-radius:10px;grid-row:span 2}
.rbh .carte h3{font-family:var(--body);font-size:16px;font-weight:700;line-height:1.35;margin:0}
.rbh .meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.rbh .tag{background:#f6ead8;border-radius:6px;padding:1px 8px;font-size:12px;color:var(--brun)}
.rbh .resume{grid-column:1/-1;font-size:13.5px;color:var(--doux);margin:2px 0 0}
.rbh .carte.img .resume{grid-column:2}
.rbh .limite{text-align:right;font-size:12px;color:var(--doux);white-space:nowrap}
.rbh .limite b{display:block;font-size:14px;color:var(--texte)}
.rbh .limite.urgent b{color:var(--alerte)}
.rbh .limite.passee b{color:#9a8a7b;text-decoration:line-through}
.rbh .plus{display:block;margin:14px auto 0;background:var(--brun);color:var(--creme);border:0;border-radius:12px;padding:11px 22px;font-weight:700;cursor:pointer;font-family:var(--body);font-size:14px}
.rbh .plus:hover{filter:brightness(1.15)}
.rbh .vide{background:var(--papier);border:1px dashed var(--bord);border-radius:16px;padding:16px;color:var(--doux);font-size:14px}
.rbh .charge{color:var(--doux);font-size:14px;padding:8px 2px}
@media (max-width:860px){
 .rbh .filtres{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:560px){
 .rbh .boite{padding:16px 14px 14px;border-radius:16px}
 .rbh h2{font-size:19px}
 .rbh .go{padding:0 14px}
 .rbh .filtres{grid-template-columns:1fr 1fr}
 .rbh .ouv{margin-left:0;width:100%}
 .rbh .carte{grid-template-columns:1fr}
 .rbh .carte.img{grid-template-columns:72px minmax(0,1fr)}
 .rbh .carte img{width:72px;height:56px}
 .rbh .carte.img .resume{grid-column:1/-1}
 .rbh .limite{text-align:left;white-space:normal}
 .rbh .limite b{display:inline;margin:0 6px}
}`;

function chargerPolices() {
  if (document.getElementById('ohsa-polices')) return;
  const l = document.createElement('link');
  l.id = 'ohsa-polices';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap';
  document.head.appendChild(l);
}

class RechercheBlogHsa extends HTMLElement {
  static get observedAttributes() { return ['resultats', 'criteres']; }

  constructor() {
    super();
    this.c = { q: '', rubrique: 'opportunites', n: '', d: '', p: '', ouvertes: true, bientot: false, page: 0 };
    this.items = [];
    this.total = 0;
    this.etat = 'repos'; // repos | chargement | ok | erreur
  }

  connectedCallback() {
    chargerPolices();
    if (!this.dejaRendu) this.rendreForm();
    this.dejaRendu = true;
  }

  attributeChangedCallback(nom, ancien, val) {
    if (nom === 'criteres' && val) { // pré-remplissage depuis l'adresse (?q=...)
      try { Object.assign(this.c, JSON.parse(val)); } catch (e) { return; }
      this.rendreForm();
      this.lancer(0);
      return;
    }
    if (nom === 'resultats') {
      let r;
      try { r = JSON.parse(val || 'null'); } catch (e) { r = null; }
      if (!r) return;
      if (!r.ok) { this.etat = 'erreur'; this.rendreRes(); return; }
      this.total = r.total;
      this.parPage = r.parPage || 20;
      this.items = r.page > 0 ? this.items.concat(r.items) : r.items;
      this.etat = 'ok';
      this.rendreRes();
    }
  }

  actif() {
    const c = this.c;
    return !!(c.q.trim() || c.n || c.d || c.p || c.bientot || c.rubrique !== 'opportunites');
  }

  lancer(page) {
    if (!this.actif()) { this.etat = 'repos'; this.items = []; this.rendreRes(); return; }
    this.c.page = page;
    if (page === 0) { this.etat = 'chargement'; this.rendreRes(); }
    else { const b = this.querySelector('.plus'); if (b) { b.disabled = true; b.textContent = 'Chargement…'; } }
    this.dispatchEvent(new CustomEvent('recherche', { detail: Object.assign({}, this.c) }));
  }

  rendreForm() {
    const c = this.c;
    const opp = c.rubrique === 'opportunites' || c.rubrique === 'tout';
    this.innerHTML = `<style>${CSS}</style><div class="rbh"><div class="boite">
<h2>Trouver une <em>opportunité</em></h2>
<p class="sous">Bourses, doctorats, postdocs, stages et appels : tapez un mot-clé ou choisissez vos filtres.</p>
<form role="search" novalidate>
 <div class="ligne">
  <label class="champ"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2a1305" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
  <input type="search" name="q" value="${esc(c.q)}" placeholder="Ex. : bourse master santé, Mastercard, Canada…" aria-label="Rechercher dans le blog" enterkeyhint="search" autocomplete="off"></label>
  <button class="go" type="submit">Rechercher</button>
 </div>
 <div class="filtres">
  <select name="rubrique" aria-label="Rubrique">${options(RUBRIQUES, c.rubrique)}</select>
  <select name="n" aria-label="Niveau"${opp ? '' : ' disabled'}>${options(NIVEAUX, c.n)}</select>
  <select name="d" aria-label="Domaine"${opp ? '' : ' disabled'}>${options(DOMAINES, c.d)}</select>
  <select name="p" aria-label="Destination"${opp ? '' : ' disabled'}>${options(PAYS, c.p)}</select>
 </div>
 <div class="bas">
  ${RACCOURCIS.map(([t], i) => `<button type="button" class="puce" data-r="${i}">${esc(t)}</button>`).join('')}
  <label class="ouv"><input type="checkbox" name="ouvertes"${c.ouvertes ? ' checked' : ''}${opp ? '' : ' disabled'}> Masquer les opportunités expirées</label>
 </div>
</form></div><div class="res" aria-live="polite"></div></div>`;

    const f = this.querySelector('form');
    f.addEventListener('submit', e => { e.preventDefault(); this.lire(); this.lancer(0); const i = f.q; if (i) i.blur(); });
    f.querySelectorAll('select').forEach(s => s.addEventListener('change', () => {
      this.lire();
      if (s.name === 'rubrique') { this.rendreForm(); }
      this.lancer(0);
    }));
    f.ouvertes.addEventListener('change', () => { this.lire(); this.lancer(0); });
    f.querySelectorAll('.puce').forEach(b => b.addEventListener('click', () => {
      const r = RACCOURCIS[Number(b.dataset.r)][1];
      this.lire();
      Object.assign(this.c, { rubrique: 'opportunites', n: '', d: '', p: '', bientot: false }, r);
      this.rendreForm();
      this.lancer(0);
    }));
    this.rendreRes();
  }

  lire() {
    const f = this.querySelector('form');
    if (!f) return;
    this.c.q = f.q.value.trim();
    this.c.rubrique = f.rubrique.value;
    this.c.n = f.n.value; this.c.d = f.d.value; this.c.p = f.p.value;
    this.c.ouvertes = f.ouvertes.checked;
    if (this.c.rubrique !== 'opportunites' && this.c.rubrique !== 'tout') { this.c.n = ''; this.c.d = ''; this.c.p = ''; this.c.bientot = false; }
  }

  carte(o) {
    if (o.type === 'article') {
      const d = o.date ? new Date(o.date) : null;
      return `<a class="carte${o.image ? ' img' : ''}" href="${esc(o.lien)}">${o.image ? `<img src="${esc(o.image)}" alt="" loading="lazy">` : ''}
<div><h3>${esc(o.titre)}</h3>${d ? `<div class="meta"><span class="tag">Publié le ${dateFr(d)}</span></div>` : ''}</div>
${o.extrait ? `<p class="resume">${esc(o.extrait)}</p>` : ''}</a>`;
    }
    const maintenant = Date.now();
    const dl = o.dateLimite ? new Date(o.dateLimite) : null;
    const reste = dl ? Math.ceil((dl.getTime() - maintenant) / 864e5) : null;
    const cls = dl ? (reste < 0 ? ' passee' : reste <= 14 ? ' urgent' : '') : '';
    const tags = (o.niveaux || []).map(n => NOM_NIVEAU[n]).filter(Boolean).concat((o.pays || []).map(p => NOM_PAYS[p] || p)).slice(0, 4);
    const extrait = String(o.extrait || '');
    return `<a class="carte" href="${esc(o.lien)}">
<div><h3>${esc(o.titre)}</h3>${tags.length ? `<div class="meta">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</div>
<div class="limite${cls}">${dl ? `Date limite<b>${dateFr(dl)}</b>${reste < 0 ? 'Expirée' : reste === 0 ? 'Aujourd’hui' : `J-${reste}`}` : 'Date limite<b>voir l’article</b>'}</div>
${extrait ? `<p class="resume">${esc(extrait.length > 180 ? extrait.slice(0, 177).replace(/\s+\S*$/, '') + '…' : extrait)}</p>` : ''}</a>`;
  }

  rendreRes() {
    const z = this.querySelector('.res');
    if (!z) return;
    if (this.etat === 'repos') { z.innerHTML = ''; return; }
    if (this.etat === 'chargement') { z.innerHTML = '<p class="charge">Recherche en cours…</p>'; return; }
    if (this.etat === 'erreur') { z.innerHTML = '<div class="vide">La recherche n’a pas pu aboutir. Réessayez dans un instant.</div>'; return; }
    const n = this.total;
    let h = `<div class="entete"><span><b>${n}</b> résultat${n > 1 ? 's' : ''}${this.c.q ? ` pour « ${esc(this.c.q)} »` : ''}</span><button type="button" class="effacer">Effacer la recherche ✕</button></div>`;
    if (!n) {
      h += `<div class="vide">Aucun résultat. Essayez un mot plus court${this.c.ouvertes ? ', décochez « Masquer les opportunités expirées »' : ''} ou retirez un filtre.</div>`;
    } else {
      h += `<div class="liste">${this.items.map(o => this.carte(o)).join('')}</div>`;
      if (this.items.length < n) h += `<button type="button" class="plus">Voir plus de résultats (${n - this.items.length})</button>`;
    }
    z.innerHTML = h;
    const ef = z.querySelector('.effacer');
    if (ef) ef.addEventListener('click', () => {
      this.c = { q: '', rubrique: 'opportunites', n: '', d: '', p: '', ouvertes: true, bientot: false, page: 0 };
      this.etat = 'repos'; this.items = [];
      this.rendreForm();
      this.dispatchEvent(new CustomEvent('recherche', { detail: { efface: true } }));
    });
    const pl = z.querySelector('.plus');
    if (pl) pl.addEventListener('click', () => this.lancer((this.c.page || 0) + 1));
  }
}

if (!customElements.get('recherche-blog-hsa')) customElements.define('recherche-blog-hsa', RechercheBlogHsa);
