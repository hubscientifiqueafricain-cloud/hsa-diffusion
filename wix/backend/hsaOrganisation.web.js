// backend/hsaOrganisation.web.js — Espace organisation HSA (1er déc. 2026)
// Un membre gère une fiche de la collection Organisations si :
//  - son e-mail de connexion figure dans le contact de la fiche (nouveauChamp) ou dans emailsGestionnaires, ou
//  - sa revendication (RevendicationsOrganisations) a un statut qui commence par « valid ».
// Toutes les écritures vérifient ce droit côté serveur.
import { Permissions, webMethod } from 'wix-web-module';
import { currentMember } from 'wix-members-backend';
import { orders } from 'wix-pricing-plans.v2';
import wixData from 'wix-data';
import { elevate } from 'wix-auth';
import { members as wMembers } from 'wix-members.v2';
import { mediaManager } from 'wix-media-backend';

const SITE = 'https://www.hubscientifiqueafricain.com';
const OPTS = { suppressAuth: true };
const OWNER = '3126f788-7a1c-49e0-9ba2-2bb299deac0f';
const CAT_OPPORTUNITES = 'dd70f3eb-3515-470c-b425-9be708c28661';
const SOLUTIONS_PLAN_IDS = ['8b5dc3a0-8d37-4212-b823-eb1b4eac2fe0', '670b18bc-cfe1-453d-a283-f1968397d41f'];
const TYPES = ['catalogue', 'actualite', 'projet', 'emploi', 'culture', 'opportunite', 'evenement'];

async function safe(fn, fallback) { try { return await fn(); } catch (e) { console.error('hsaOrganisation', e); return fallback; } }
const normer = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const emailsDe = (o) => [o.nouveauChamp, o.emailsGestionnaires].filter(Boolean).join(',').toLowerCase().split(/[,;\s]+/).filter((x) => x.includes('@'));

function imageUrl(v) {
  if (!v) return '';
  const s = String(v);
  const m = /^wix:image:\/\/v1\/([^/]+)\//.exec(s);
  if (m) return 'https://static.wixstatic.com/media/' + m[1];
  return s;
}

async function moi() {
  const m = await currentMember.getMember({ fieldsets: ['FULL'] });
  return {
    id: m._id,
    email: (m.loginEmail || '').toLowerCase(),
    nom: [m.contactDetails && m.contactDetails.firstName, m.contactDetails && m.contactDetails.lastName].filter(Boolean).join(' ') || (m.profile && m.profile.nickname) || ''
  };
}

async function toutesOrgs() {
  const all = [];
  let res = await wixData.query('Organisations').limit(1000).find(OPTS);
  all.push(...res.items);
  while (res.hasNext()) { res = await res.next(); all.push(...res.items); }
  return all;
}

async function revendications(memberId) {
  return safe(async () => {
    const r = await wixData.query('RevendicationsOrganisations').eq('memberId', memberId).limit(50).find(OPTS);
    return r.items;
  }, []);
}

async function mesOrgsBrutes(m) {
  const [orgs, revs] = await Promise.all([toutesOrgs(), revendications(m.id)]);
  const valides = new Set(revs.filter((r) => /^valid/i.test(String(r.statut || '').trim())).map((r) => r.ficheId));
  const miennes = orgs.filter((o) => valides.has(o._id) || (m.email && emailsDe(o).includes(m.email)));
  return { miennes, orgs, revs };
}

// Accès réservé aux organisations abonnées à Solutions HSA (formule mensuelle ou annuelle active et payée).
async function abonne(m) {
  if (m.id === OWNER) return true;
  const s = await solutionsDe(m.id);
  return !!s.actif;
}
async function exigerAbonnement(m) {
  if (!(await abonne(m))) throw new Error('Espace réservé aux organisations abonnées à Solutions HSA.');
}

async function verifier(orgId) {
  const m = await moi();
  await exigerAbonnement(m);
  const r = await wixData.get('Organisations', orgId, OPTS);
  if (!r) throw new Error('Fiche introuvable.');
  const revs = await revendications(m.id);
  const ok = (m.email && emailsDe(r).includes(m.email)) || revs.some((x) => x.ficheId === orgId && /^valid/i.test(String(x.statut || '').trim()));
  if (!ok) throw new Error('Tu n’es pas gestionnaire de cette organisation.');
  return { m, fiche: r };
}

function versOrg(o) {
  return {
    id: o._id,
    nom: o.title || o.nomDeLorganisation || 'Organisation',
    type: o.typeDorganisation || '',
    localisation: o.localisation || '',
    breve: o.brveDescription || '',
    description: o.description || '',
    logo: imageUrl(o.image),
    couverture: imageUrl(o.imageDeCouverture),
    tel: o.tlphone || '',
    email: o.emailPublic || o.nouveauChamp || '',
    creation: o.dateDeCration || '',
    oppType: o.typeDopportunitsOffert || '',
    site: o.siteWeb || '',
    linkedin: o.linkedin || '',
    url: o['link-organisations-title'] ? SITE + o['link-organisations-title'] : '',
    gestionnaires: emailsDe(o)
  };
}

async function mentionsDe(nom) {
  if (!nom || nom.length < 3) return [];
  return safe(async () => {
    const r = await wixData.query('Blog/Posts').contains('plainContent', nom).descending('publishedDate').limit(30).find(OPTS);
    return r.items.map((p) => ({ titre: p.title, url: p.postPageUrl ? SITE + p.postPageUrl : SITE + '/blog', date: p.publishedDate, vues: p.viewCount || 0, likes: p.likeCount || 0 }));
  }, []);
}

async function contenusDe(orgId) {
  return safe(async () => {
    const r = await wixData.query('ContenusOrganisations').eq('orgId', orgId).descending('_createdDate').limit(500).find(OPTS);
    return r.items.map(versContenu);
  }, []);
}
const versContenu = (c) => ({ id: c._id, type: c.type, titre: c.title, data: c.data || {}, statut: c.statut || 'en_revue', date: c._createdDate });

async function solutionsDe(memberId) {
  return safe(async () => {
    const r = await elevate(orders.managementListOrders)({ buyerIds: [memberId] });
    const list = (r && (r.orders || r)) || [];
    const o = list.find((x) => SOLUTIONS_PLAN_IDS.includes(x.planId) && x.status === 'ACTIVE' && !['UNPAID', 'FAILED', 'PENDING', 'REFUNDED'].includes(x.lastPaymentStatus));
    return o ? { actif: true, formule: o.planId === SOLUTIONS_PLAN_IDS[1] ? 'annuelle' : 'mensuelle', fin: o.endDate || null } : { actif: false };
  }, { actif: false });
}

async function recusDe(email) {
  if (!email) return [];
  return safe(async () => {
    const r = await wixData.query('RecusHSA').eq('email', email).descending('_createdDate').limit(20).find(OPTS);
    return r.items.map((x) => ({ numero: x.numero, date: x.date || x._createdDate, offre: x.offre, montant: x.montant_fcfa, url: x.recu_url }));
  }, []);
}

async function prefsDe(memberId) {
  return safe(async () => {
    const r = await wixData.query('PreferencesMembres').eq('memberId', memberId).limit(1).find(OPTS);
    return (r.items[0] && r.items[0].prefs) || {};
  }, {});
}

async function opportunitesRecentes() {
  return safe(async () => {
    const r = await wixData.query('Blog/Posts').hasSome('categories', [CAT_OPPORTUNITES]).descending('publishedDate').limit(3).find(OPTS);
    return r.items.map((p) => ({ titre: p.title, url: SITE + p.postPageUrl, date: p.publishedDate }));
  }, []);
}

export const getEspaceOrganisation = webMethod(Permissions.SiteMember, async () => {
  const m = await moi();
  const abo = await solutionsDe(m.id);
  if (!abo.actif && m.id !== OWNER) return { type: 'organisation', verrou: true, membre: { nom: m.nom }, solutions: abo };
  const { miennes, orgs, revs } = await mesOrgsBrutes(m);
  let liste = miennes, apercu = false;
  if (!liste.length && m.id === OWNER) {
    // Aperçu pour l'administrateur : une fiche complète de l'annuaire, en lecture seule.
    const exemple = orgs.find((o) => o.image && o.imageDeCouverture && (o.description || '').length > 300) || orgs[0];
    liste = exemple ? [exemple] : [];
    apercu = true;
  }
  const [fiches, solutions, recus, prefs, opportunites] = await Promise.all([
    Promise.all(liste.slice(0, 5).map(async (o) => {
      const x = versOrg(o);
      const [mentions, contenus] = await Promise.all([mentionsDe(x.nom), contenusDe(o._id)]);
      x.mentions = mentions;
      x.vuesMentions = mentions.reduce((a, p) => a + p.vues, 0);
      x.contenus = contenus;
      return x;
    })),
    abo, recusDe(m.email), prefsDe(m.id), opportunitesRecentes()
  ]);
  const enAttente = revs.filter((r) => !/^valid/i.test(String(r.statut || '').trim())).map((r) => ({ nom: r.title, statut: r.statut }));
  return { type: 'organisation', membre: { nom: m.nom, email: m.email }, orgs: fiches, apercu, adminSansAbo: !abo.actif, solutions, recus, prefs, opportunites, enAttente };
});

// ---------- Ma page ----------
const CHAMPS = { nom: 'title', type: 'typeDorganisation', breve: 'brveDescription', description: 'description', localisation: 'localisation', creation: 'dateDeCration', site: 'siteWeb', email: 'emailPublic', tel: 'tlphone', oppType: 'typeDopportunitsOffert', linkedin: 'linkedin' };
async function envoyerImage(dataUrl, dossier, nom) {
  const mt = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!mt) return '';
  const buf = Buffer.from(mt[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) throw new Error('Image trop lourde (5 Mo maximum).');
  const f = await mediaManager.upload(dossier, buf, nom + '.jpg', { mediaOptions: { mimeType: mt[1], mediaType: 'image' }, metadataOptions: { isPrivate: false, isVisitorUpload: true } });
  return f.fileUrl || '';
}
export const orgSave = webMethod(Permissions.SiteMember, async (a) => {
  const { fiche } = await verifier(a && a.orgId);
  const c = (a && a.champs) || {};
  Object.keys(CHAMPS).forEach((k) => { if (typeof c[k] === 'string') fiche[CHAMPS[k]] = c[k].slice(0, k === 'description' ? 6000 : 300); });
  if (c.nom) fiche.nomDeLorganisation = c.nom.slice(0, 300);
  const pile = Date.now().toString(36);
  if (c.logo) fiche.image = await envoyerImage(c.logo, '/organisations', 'logo-' + pile);
  if (c.couverture) fiche.imageDeCouverture = await envoyerImage(c.couverture, '/organisations', 'couverture-' + pile);
  const r = await wixData.update('Organisations', fiche, OPTS);
  return versOrg(r);
});

// ---------- Contenus (produits, actualités, projets, offres, culture, opportunités, événements) ----------
export const orgContenu = webMethod(Permissions.SiteMember, async (a) => {
  a = a || {};
  const { m } = await verifier(a.orgId);
  if (a.action === 'retirer') {
    const c = await wixData.get('ContenusOrganisations', a.id, OPTS);
    if (!c || c.orgId !== a.orgId) throw new Error('Élément introuvable.');
    await wixData.remove('ContenusOrganisations', a.id, OPTS);
    return { ok: true };
  }
  if (!TYPES.includes(a.type)) throw new Error('Type de contenu inconnu.');
  const data = {};
  Object.keys(a.data || {}).slice(0, 20).forEach((k) => { data[String(k).slice(0, 40)] = String(a.data[k] || '').slice(0, 6000); });
  const pile = Date.now().toString(36);
  for (const k of Object.keys(a.images || {}).slice(0, 2)) {
    const u = await envoyerImage(a.images[k], '/organisations/contenus', k + '-' + pile).catch(() => '');
    if (u) data[k] = u;
  }
  if (a.action === 'modifier') {
    const c = await wixData.get('ContenusOrganisations', a.id, OPTS);
    if (!c || c.orgId !== a.orgId) throw new Error('Élément introuvable.');
    c.title = String(a.titre || c.title).slice(0, 300);
    c.data = Object.assign({}, c.data || {}, data);
    c.statut = 'en_revue';
    return versContenu(await wixData.update('ContenusOrganisations', c, OPTS));
  }
  const titre = String(a.titre || '').trim();
  if (!titre) throw new Error('Le titre est obligatoire.');
  const ins = await wixData.insert('ContenusOrganisations', { title: titre.slice(0, 300), orgId: a.orgId, memberId: m.id, email: m.email, type: a.type, data, statut: 'en_revue' }, OPTS);
  return versContenu(ins);
});

// ---------- Équipe ----------
export const orgGestionnaire = webMethod(Permissions.SiteMember, async (a) => {
  const { fiche } = await verifier(a && a.orgId);
  const e = String((a && a.email) || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) throw new Error('Adresse e-mail invalide.');
  const liste = String(fiche.emailsGestionnaires || '').toLowerCase().split(/[,;\s]+/).filter((x) => x.includes('@'));
  if (!liste.includes(e)) liste.push(e);
  fiche.emailsGestionnaires = liste.join(', ');
  const r = await wixData.update('Organisations', fiche, OPTS);
  return emailsDe(r);
});

// ---------- Vivier de talents : membres au profil public ----------
function champsProfil(mb) {
  const cf = (mb.contact && mb.contact.customFields) || {};
  const val = (re) => { const k = Object.keys(cf).find((x) => re.test(x) || re.test(normer(cf[x] && cf[x].name))); return k ? String(cf[k].value || '') : ''; };
  return { univ: val(/universit|institutions-de-formation/), disc: val(/disciplin/), cles: [val(/mots-cles/), val(/themes-de-recherche|themes de recherche/)].join(' '), titre: (mb.profile && mb.profile.title) || '' };
}
export const orgTalents = webMethod(Permissions.SiteMember, async (q) => {
  await exigerAbonnement(await moi());
  const mots = normer(q).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (!mots.length) return [];
  const [res0, prefs] = await Promise.all([
    elevate(wMembers.queryMembers)({ fieldsets: ['FULL'] }).limit(100).find(),
    safe(async () => { const r = await wixData.query('PreferencesMembres').limit(1000).find(OPTS); const p = {}; r.items.forEach((x) => { p[x.memberId] = x.prefs || {}; }); return p; }, {})
  ]);
  const tous = [];
  let res = res0;
  for (let p = 0; p < 10; p++) { tous.push(...(res.items || [])); if (!res.hasNext || !res.hasNext()) break; res = await res.next(); }
  const notes = tous.filter((x) => x.status === 'APPROVED' && x.profile && x.profile.slug && x.privacyStatus !== 'PRIVATE' && (prefs[x._id] || {}).profil !== false).map((x) => {
    const c = champsProfil(x);
    const txt = { univ: normer(c.univ), disc: normer(c.disc), cles: normer(c.cles + ' ' + c.titre), nom: normer(x.profile.nickname) };
    let n = 0, raison = '';
    mots.forEach((w) => {
      if (txt.disc.includes(w)) { n += 3; raison = raison || 'Discipline : ' + c.disc; }
      if (txt.cles.includes(w)) { n += 2; raison = raison || 'Mots-clés proches'; }
      if (txt.univ.includes(w)) { n += 2; raison = raison || c.univ; }
      if (txt.nom.includes(w)) { n += 1; raison = raison || 'Nom'; }
    });
    return { x, c, n, raison };
  }).filter((o) => o.n > 0).sort((a, b) => b.n - a.n || ((b.x.profile.photo && b.x.profile.photo.url) ? 1 : 0) - ((a.x.profile.photo && a.x.profile.photo.url) ? 1 : 0)).slice(0, 24);
  return notes.map((o) => ({ nom: o.x.profile.nickname || 'Membre HSA', titre: o.c.titre || o.c.disc || '', univ: o.c.univ || '', photo: (o.x.profile.photo && o.x.profile.photo.url) || '', raison: String(o.raison).slice(0, 60), url: SITE + '/profil/' + o.x.profile.slug + '/profile' }));
});

// ---------- Demande : ajouter ou lier une organisation ----------
export const orgDemande = webMethod(Permissions.SiteMember, async (d) => {
  const m = await moi();
  d = d || {};
  const t = (k, n) => String(d[k] || '').trim().slice(0, n || 300);
  if (!t('organisation') || !t('demande')) throw new Error('Indique ta demande et le nom de l’organisation.');
  const details = ['Type : ' + t('type'), 'Fonction : ' + t('fonction'), 'E-mail officiel : ' + t('emailOfficiel'), 'Site : ' + t('site'), 'Lieu : ' + t('localisation'), 'Description : ' + t('description', 2000)].join('\n');
  await wixData.insert('DemandesHSA', { type: 'Organisation · ' + t('demande'), date: new Date(), nom: m.nom, email: m.email, telephone: t('telephone', 60), organisation: t('organisation'), objet: t('demande'), details, statut: 'nouvelle' }, OPTS);
  return { ok: true };
});
