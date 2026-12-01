// backend/hsaEmails.js — File d'attente des e-mails membres HSA (1er déc. 2026)
// Les tâches planifiées (jobs.config) préparent chaque matin les e-mails dans la collection FileEmails :
//  - du mardi au dimanche : alerte des nouvelles opportunités qui correspondent au profil du membre ;
//  - le lundi : bilan hebdomadaire (lectures, likes, classement, opportunités de la semaine).
// L'envoi lui-même se fait depuis le Gmail de HSA par un agent qui lit les lignes « a_envoyer ».
// Seuls les membres qui n'ont pas décoché la case correspondante dans Mon espace > Paramètres sont concernés.
import wixData from 'wix-data';
import { elevate } from 'wix-auth';
import { members as wMembers } from 'wix-members.v2';

const SITE = 'https://www.hubscientifiqueafricain.com';
const CAT_OPPORTUNITES = 'dd70f3eb-3515-470c-b425-9be708c28661';
const OPTS = { suppressAuth: true };
const FILE = 'FileEmails';
const ESPACE = SITE + '/mon-espace';

const normer = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const VIDES = ['universite', 'recherche', 'sciences', 'science', 'institut', 'master', 'doctorat', 'etudiant', 'etudiante', 'chercheur', 'chercheuse', 'afrique', 'africain', 'africaine', 'pour', 'dans', 'avec', 'des', 'les', 'and', 'the', 'etude', 'etudes', 'appel', 'programme', 'bourse', 'bourses', 'candidature', 'candidatures', 'ouvert', 'ouverte', 'internationale', 'international', 'national', 'nationale', 'recrute', 'offre', 'poste', 'jeunes', 'femmes', 'projet', 'projets', 'prix', '2026', '2027', 'doctorant', 'doctorante', 'doctorants', 'doctoral', 'doctorale', 'doctorales', 'salarie', 'salariee', 'finance', 'financee', 'financement', 'financements', 'universitaire', 'centre', 'ecole', 'faculte', 'departement', 'laboratoire', 'postdoc', 'postdoctoral', 'postdoctorale', 'post', 'chaire', 'contrat', 'emploi', 'stage', 'mobilite', 'reseau', 'marie', 'curie', 'europeen', 'europeenne', 'monde', 'mondial', 'nouveau', 'nouvelle', 'cette', 'entre', 'leur', 'sont', 'plus', 'tout', 'tous', 'sous', 'vers', 'chez', 'apres', 'avant', 'date', 'limite', 'salaire', 'mois', 'brut', 'annee', 'annees'];
const mots = (t) => new Set(normer(t).split(/[^a-z0-9]+/).filter((w) => w.length > 4 && !VIDES.includes(w)));
const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const couper = (t, n) => (t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…');
const fmt = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function champsProfil(mb) {
  const cf = (mb.contact && mb.contact.customFields) || {};
  const val = (re) => { const k = Object.keys(cf).find((x) => re.test(x) || re.test(normer(cf[x] && cf[x].name))); return k ? String(cf[k].value || '') : ''; };
  return { disc: val(/disciplin/), cles: [val(/mots-cles/), val(/themes-de-recherche|themes de recherche/)].join(' '), titre: (mb.profile && mb.profile.title) || '' };
}

async function tousMembres() {
  const tous = [];
  let res = await elevate(wMembers.queryMembers)({ fieldsets: ['FULL'] }).limit(100).find();
  for (let p = 0; p < 30; p++) {
    tous.push(...(res.items || []));
    if (!res.hasNext || !res.hasNext()) break;
    res = await res.next();
  }
  return tous.filter((m) => m.status === 'APPROVED' && m.loginEmail).map((m) => {
    const c = champsProfil(m);
    const prenom = (m.contact && m.contact.firstName) || (m.profile && m.profile.nickname) || '';
    return { id: m._id, email: String(m.loginEmail).toLowerCase(), prenom: String(prenom).split(/\s+/)[0], mots: mots(c.disc + ' ' + c.cles + ' ' + c.titre) };
  });
}

async function prefsParMembre() {
  const r = await wixData.query('PreferencesMembres').limit(1000).find(OPTS);
  const p = {};
  r.items.forEach((x) => { p[x.memberId] = x.prefs || {}; });
  return p;
}

async function opportunitesDepuis(depuis) {
  const r = await wixData.query('Blog/Posts').hasSome('categories', [CAT_OPPORTUNITES]).ge('publishedDate', depuis)
    .descending('publishedDate').limit(100).find(OPTS);
  return r.items.map((p) => ({ titre: p.title, url: SITE + p.postPageUrl, extrait: couper(p.excerpt || '', 170), mots: mots(p.title) }));
}

function pourMembre(m, opps) {
  return opps.map((o) => ({ o, n: [...m.mots].filter((w) => o.mots.has(w)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.o);
}

async function dejaEnFile(type, jour) {
  const r = await wixData.query(FILE).eq('type', type).eq('jour', jour).limit(1000).find(OPTS);
  return new Set(r.items.map((x) => x.memberId));
}

// ---------- Gabarit commun ----------
function gabarit(titre, corps, bouton) {
  return '<div style="background:#f4f4f6;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1d1d1f">'
    + '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">'
    + '<div style="background:#0f1a2b;padding:18px 24px"><span style="color:#f6c400;font-weight:bold;font-size:20px">HSA</span>'
    + '<span style="color:#ffffff;font-size:13px;margin-left:8px">Hub Scientifique Africain</span></div>'
    + '<div style="padding:24px"><h1 style="font-size:20px;margin:0 0 16px">' + esc(titre) + '</h1>' + corps
    + '<p style="margin:24px 0 8px"><a href="' + bouton.url + '" style="background:#f6c400;color:#0f1a2b;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;display:inline-block">' + esc(bouton.texte) + '</a></p></div>'
    + '<div style="padding:16px 24px;border-top:1px solid #eee;font-size:12px;color:#6e6e73;line-height:1.5">'
    + 'HSA, le réseau social scientifique n°1 dédié à la valorisation des résultats de la recherche.<br>'
    + 'Tu reçois cet e-mail car tu es membre de HSA. Pour ne plus le recevoir, décoche la case dans '
    + '<a href="' + ESPACE + '" style="color:#6e6e73">Mon espace &gt; Paramètres</a>.</div></div></div>';
}

function listeOpps(opps) {
  return '<ul style="padding-left:18px;margin:0">' + opps.map((o) => '<li style="margin:0 0 12px"><a href="' + o.url + '" style="color:#0a58ca;font-weight:bold;text-decoration:none">' + esc(o.titre) + '</a>'
    + (o.extrait ? '<br><span style="font-size:13px;color:#555">' + esc(o.extrait) + '</span>' : '') + '</li>').join('') + '</ul>';
}

// ---------- Alertes opportunités (tous les jours sauf le lundi) ----------
export async function preparerAlertes(seulement) {
  const jour = new Date().toISOString().slice(0, 10);
  const opps = await opportunitesDepuis(new Date(Date.now() - (seulement ? 7 * 24 : 24) * 3600000));
  if (!opps.length) return { jour, opportunites: 0, prepares: 0 };
  const [membres, prefs, deja] = await Promise.all([tousMembres(), prefsParMembre(), dejaEnFile('alerte', jour)]);
  const lignes = [];
  membres.forEach((m) => {
    if (seulement && m.id !== seulement) return;
    if ((prefs[m.id] || {}).alertes === false || deja.has(m.id) || !m.mots.size) return;
    const choix = pourMembre(m, opps).slice(0, 5);
    if (!choix.length) return;
    const titre = choix.length > 1 ? choix.length + ' nouvelles opportunités pour toi' : 'Une nouvelle opportunité pour toi';
    const corps = '<p style="margin:0 0 16px">Bonjour ' + esc(m.prenom || '') + ',</p>'
      + '<p style="margin:0 0 16px">Voici ' + (choix.length > 1 ? 'les opportunités publiées' : 'l’opportunité publiée') + ' sur HSA ces dernières 24 heures qui ' + (choix.length > 1 ? 'correspondent' : 'correspond') + ' à ton profil.</p>' + listeOpps(choix);
    lignes.push({ memberId: m.id, email: m.email, prenom: m.prenom, type: 'alerte', jour, statut: 'a_envoyer',
      sujet: titre + ' sur HSA', html: gabarit(titre, corps, { texte: 'Voir toutes les opportunités', url: ESPACE }) });
  });
  for (let i = 0; i < lignes.length; i += 50) await wixData.bulkInsert(FILE, lignes.slice(i, i + 50), OPTS);
  const dbg = seulement ? (() => { const m = membres.find((x) => x.id === seulement); return m ? { mots: [...m.mots], cibles: pourMembre(m, opps).map((o) => o.titre + ' <= ' + [...o.mots].filter((w) => m.mots.has(w)).join(',')) } : null; })() : undefined;
  return { jour, opportunites: opps.length, prepares: lignes.length, dbg };
}

// ---------- Bilan hebdomadaire (lundi) ----------
async function statsArticles() {
  // Articles écrits par le membre + études revendiquées et validées.
  const parM = {};
  const ajoute = (mid, pid) => { (parM[mid] = parM[mid] || new Set()).add(pid); };
  const vuesPost = {};
  let res = await wixData.query('Blog/Posts').limit(100).find(OPTS);
  for (let p = 0; p < 40; p++) {
    res.items.forEach((x) => { vuesPost[x._id] = { vues: x.viewCount || 0, likes: x.likeCount || 0 }; if (x.author) ajoute(x.author, x._id); });
    if (!res.hasNext()) break;
    res = await res.next();
  }
  let rv = await wixData.query('RevendicationsEtudes').limit(1000).find(OPTS);
  const rev = [...rv.items];
  while (rv.hasNext()) { rv = await rv.next(); rev.push(...rv.items); }
  const chercheurs = new Set();
  rev.filter((x) => /^valid/i.test(String(x.statut || '').trim()) && x.memberId && x.postId).forEach((x) => { ajoute(x.memberId, x.postId); chercheurs.add(x.memberId); });
  const stats = {};
  Object.keys(parM).forEach((mid) => {
    const ids = [...parM[mid]];
    stats[mid] = { articles: ids.length, vues: ids.reduce((a, id) => a + ((vuesPost[id] || {}).vues || 0), 0), likes: ids.reduce((a, id) => a + ((vuesPost[id] || {}).likes || 0), 0) };
  });
  const classes = Object.keys(stats).filter((mid) => chercheurs.has(mid)).sort((a, b) => stats[b].vues - stats[a].vues);
  classes.forEach((mid, k) => { stats[mid].rang = k + 1; });
  return { stats, total: classes.length };
}

async function derniersBilans() {
  const r = await wixData.query(FILE).eq('type', 'bilan').descending('_createdDate').limit(1000).find(OPTS);
  const d = {};
  r.items.forEach((x) => { if (!d[x.memberId]) d[x.memberId] = x; });
  return d;
}

export async function preparerBilans(seulement) {
  const jour = new Date().toISOString().slice(0, 10);
  const [membres, prefs, deja, opps, st, avant] = await Promise.all([
    tousMembres(), prefsParMembre(), dejaEnFile('bilan', jour),
    opportunitesDepuis(new Date(Date.now() - 7 * 86400000)), statsArticles(), derniersBilans()
  ]);
  const lignes = [];
  membres.forEach((m) => {
    if (seulement && m.id !== seulement) return;
    if ((prefs[m.id] || {}).hebdo === false || deja.has(m.id)) return;
    const s = st.stats[m.id];
    const prec = avant[m.id];
    const pour = pourMembre(m, opps);
    const choix = pour.concat(opps.filter((o) => !pour.includes(o))).slice(0, 5);
    let corps = '<p style="margin:0 0 16px">Bonjour ' + esc(m.prenom || '') + ',</p><p style="margin:0 0 16px">Voici ton bilan HSA de la semaine.</p>';
    if (s) {
      const dv = prec && typeof prec.vues === 'number' ? s.vues - prec.vues : null;
      const dl = prec && typeof prec.likes === 'number' ? s.likes - prec.likes : null;
      const cel = (val, lib, delta) => '<td style="padding:12px;background:#f7f7f9;border-radius:8px;text-align:center;width:33%"><div style="font-size:22px;font-weight:bold">' + val + '</div><div style="font-size:12px;color:#555">' + lib + '</div>'
        + (delta !== null && delta > 0 ? '<div style="font-size:12px;color:#1a7f37">+' + fmt(delta) + ' cette semaine</div>' : '') + '</td>';
      corps += '<table role="presentation" width="100%" cellspacing="6" style="margin:0 0 16px"><tr>'
        + cel(fmt(s.vues), 'lectures de tes articles', dv) + cel(fmt(s.likes), 'likes', dl) + (s.rang ? cel(s.rang + '<span style="font-size:13px"> / ' + st.total + '</span>', 'classement des chercheurs', null) : cel(fmt(s.articles), s.articles > 1 ? 'articles' : 'article', null)) + '</tr></table>';
    } else {
      corps += '<p style="margin:0 0 16px;padding:12px;background:#fff8d6;border-radius:8px">Tu n’as pas encore d’article sur HSA. Propose ta première étude depuis Mon espace : notre équipe la transforme en article grand public et tu entres dans le classement des chercheurs.</p>';
    }
    if (choix.length) corps += '<h2 style="font-size:16px;margin:8px 0 12px">Opportunités de la semaine</h2>' + listeOpps(choix);
    if (!m.mots.size) corps += '<p style="font-size:13px;color:#555;margin:16px 0 0">Astuce : renseigne ta discipline et tes mots-clés dans ton profil pour recevoir des alertes ciblées.</p>';
    lignes.push({ memberId: m.id, email: m.email, prenom: m.prenom, type: 'bilan', jour, statut: 'a_envoyer',
      vues: s ? s.vues : 0, likes: s ? s.likes : 0,
      sujet: 'Ton bilan HSA de la semaine', html: gabarit('Ton bilan de la semaine', corps, { texte: 'Ouvrir Mon espace', url: ESPACE }) });
  });
  for (let i = 0; i < lignes.length; i += 50) await wixData.bulkInsert(FILE, lignes.slice(i, i + 50), OPTS);
  return { jour, opportunites: opps.length, prepares: lignes.length };
}

