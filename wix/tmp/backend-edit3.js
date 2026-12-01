const m = monaco.editor.getModels().find(x => x.uri.toString().endsWith('backend/hsaDashboard.web.js'));
let s = m.getValue();
const avant = s;
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error('ancre introuvable ou multiple : ' + a.slice(0, 70)); s = s.replace(a, b); };
if (!s.includes("from 'wix-groups.v2'")) {
  rep("import { submissions } from 'wix-forms.v2';", "import { submissions } from 'wix-forms.v2';\nimport { groups as gGroups, members as gMembers } from 'wix-groups.v2';\nimport { members as wMembers } from 'wix-members.v2';\nimport { mediaManager } from 'wix-media-backend';");
}
const helpers = `// ---- Mon espace, 3e partie (1er déc. 2026) : préférences, groupes, membres à suivre, article ----
const PREFS_DEFAUT = { classement: true, profil: true, alertes: true, hebdo: true };
async function prefsDe(memberId) {
  return safe(async () => {
    const r = await wixData.query('PreferencesMembres').eq('memberId', memberId).limit(1).find(OPTS);
    return Object.assign({}, PREFS_DEFAUT, (r.items[0] && r.items[0].prefs) || {});
  }, Object.assign({}, PREFS_DEFAUT));
}
async function membresMasques() {
  return safe(async () => {
    const r = await wixData.query('PreferencesMembres').limit(1000).find(OPTS);
    return new Set(r.items.filter((x) => x.prefs && x.prefs.classement === false).map((x) => x.memberId));
  }, new Set());
}
export const enregistrerPreferences = webMethod(Permissions.SiteMember, async (prefs) => {
  const m = await currentMember.getMember();
  const propres = {};
  Object.keys(PREFS_DEFAUT).forEach((k) => { if (prefs && typeof prefs[k] === 'boolean') propres[k] = prefs[k]; });
  const r = await wixData.query('PreferencesMembres').eq('memberId', m._id).limit(1).find(OPTS);
  const ligne = r.items[0] ? Object.assign(r.items[0], { prefs: Object.assign({}, PREFS_DEFAUT, r.items[0].prefs || {}, propres) }) : { memberId: m._id, prefs: Object.assign({}, PREFS_DEFAUT, propres) };
  const ok = await wixData.save('PreferencesMembres', ligne, OPTS);
  return ok.prefs;
});

// Groupes : ceux du membre (rejoints ou en attente) et les autres groupes publics à rejoindre.
async function groupesDe(memberId) {
  return safe(async () => {
    const [lg, lm] = await Promise.all([
      elevate(gGroups.listGroups)({ limit: 100 }),
      elevate(gMembers.listMemberships)(memberId, { limit: 100 }).catch(() => ({ memberships: [] }))
    ]);
    const statut = {};
    (lm.memberships || []).forEach((x) => { statut[x.groupId] = x.status; });
    return (lg.groups || []).filter((g) => statut[g._id] || g.privacyStatus !== 'SECRET').map((g) => ({
      id: g._id, nom: g.name || g.title || 'Groupe', membres: g.membersCount || 0,
      prive: g.privacyStatus !== 'PUBLIC', statut: statut[g._id] || '',
      activite: g.lastActivityDate || g.recentActivityDate || null,
      url: SITE + '/page-du-groupe/' + g.slug
    }));
  }, []);
}

// Membres à suivre : même université, même discipline ou mêmes mots-clés ; sinon au hasard parmi les profils avec photo.
const normer = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
const mots = (t) => new Set(normer(t).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !['universite', 'recherche', 'sciences', 'science', 'institut', 'master', 'doctorat', 'etudiant', 'etudiante'].includes(w)));
function champsProfil(mb) {
  const cf = (mb.contact && mb.contact.customFields) || {};
  const val = (re) => { const k = Object.keys(cf).find((x) => re.test(x) || re.test(normer(cf[x] && cf[x].name))); return k ? String(cf[k].value || '') : ''; };
  return { univ: val(/universit|institutions-de-formation/), disc: val(/disciplin/), cles: [val(/mots-cles/), val(/themes-de-recherche|themes de recherche/)].join(' '), titre: (mb.profile && mb.profile.title) || '' };
}
async function membresASuivre(memberId) {
  return safe(async () => {
    const tous = [];
    let res = await elevate(wMembers.queryMembers)({ fieldsets: ['FULL'] }).limit(100).find();
    for (let p = 0; p < 6; p++) {
      tous.push(...(res.items || []));
      if (!res.hasNext || !res.hasNext()) break;
      res = await res.next();
    }
    const moi = tous.find((x) => x._id === memberId);
    const cm = moi ? champsProfil(moi) : { univ: '', disc: '', cles: '', titre: '' };
    const mu = mots(cm.univ), md = mots(cm.disc), mc = mots(cm.cles + ' ' + cm.titre);
    const inter = (a, b) => [...a].filter((w) => b.has(w)).length;
    const cands = tous.filter((x) => x._id !== memberId && x.status === 'APPROVED' && x.profile && x.profile.slug && x.privacyStatus !== 'PRIVATE');
    const notes = cands.map((x) => {
      const c = champsProfil(x);
      const su = mu.size ? inter(mu, mots(c.univ)) : 0, sd = md.size ? inter(md, mots(c.disc)) : 0, sc = mc.size ? inter(mc, mots(c.cles + ' ' + c.titre)) : 0;
      const raison = su ? 'Même université' : sd ? 'Même discipline' : sc ? 'Intérêts proches' : '';
      return { x, c, n: su * 3 + sd * 2 + sc + (x.profile.photo && x.profile.photo.url ? 0.5 : 0) + Math.random() * 0.4, raison };
    });
    let choix = notes.filter((o) => o.raison).sort((a, b) => b.n - a.n).slice(0, 8);
    if (choix.length < 8) {
      const reste = notes.filter((o) => !o.raison && o.x.profile.photo && o.x.profile.photo.url).sort(() => Math.random() - 0.5);
      choix = choix.concat(reste.slice(0, 8 - choix.length).map((o) => Object.assign(o, { raison: 'Membre actif de HSA' })));
    }
    return {
      critere: !!(mu.size || md.size || mc.size),
      liste: choix.map((o) => ({ nom: o.x.profile.nickname || 'Membre HSA', titre: o.c.titre || o.c.disc || '', univ: o.c.univ || '', photo: (o.x.profile.photo && o.x.profile.photo.url) || '', raison: o.raison, url: SITE + '/profil/' + o.x.profile.slug + '/profile' }))
    };
  }, { critere: false, liste: [] });
}

async function catOffres() {
  return safe(async () => {
    const c = await wixData.query('Blog/Categories').limit(100).find(OPTS);
    const cat = c.items.find((x) => /^offres?$/i.test(x.label || '') || /^offres?$/i.test(x.slug || ''));
    return cat ? { url: SITE + '/publications/categories/' + cat.slug, nb: cat.postCount || 0 } : { url: '', nb: 0 };
  }, { url: '', nb: 0 });
}

// Recherche dans l'annuaire des organisations (pour revendiquer une fiche depuis Mon espace).
export const chercherOrganisations = webMethod(Permissions.SiteMember, async (q) => {
  const t = String(q || '').trim();
  if (t.length < 2) return [];
  const r = await wixData.query('Organisations').contains('title', t).limit(10).find(OPTS);
  return r.items.map((o) => ({ id: o._id, nom: o.title, lieu: o.localisation || '', type: o.typeDorganisation || '', url: o['link-organisations-title'] ? SITE + o['link-organisations-title'] : '' }));
});

// Proposition d'article de vulgarisation envoyée depuis Mon espace.
async function envoyerImage(dataUrl, nom) {
  const mt = /^data:(image\\/[a-z+]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!mt) return '';
  const buf = Buffer.from(mt[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) return '';
  const f = await mediaManager.upload('/propositions-articles', buf, nom + '.' + (mt[1].split('/')[1] || 'jpg').replace('jpeg', 'jpg'), { mediaOptions: { mimeType: mt[1], mediaType: 'image' }, metadataOptions: { isPrivate: false, isVisitorUpload: true } });
  return f.fileUrl || '';
}
export const proposerArticle = webMethod(Permissions.SiteMember, async (d) => {
  const mb = await me();
  d = d || {};
  const rep = {};
  Object.keys(d.reponses || {}).slice(0, 60).forEach((k) => { rep[String(k).slice(0, 120)] = String(d.reponses[k] || '').slice(0, 5000); });
  const titre = rep['Titre exact de l’étude'] || '';
  if (!titre.trim()) throw new Error('Indique au moins le titre exact de ton étude.');
  const pile = Date.now().toString(36);
  const portrait = d.portrait ? await envoyerImage(d.portrait, 'portrait-' + pile).catch(() => '') : '';
  const photos = [];
  for (let i = 0; i < Math.min(3, (d.photos || []).length); i++) {
    const u = await envoyerImage(d.photos[i], 'photo-' + pile + '-' + (i + 1)).catch(() => '');
    if (u) photos.push({ type: 'image', src: u, title: rep['Légende et crédit de chaque photo'] || '' });
  }
  const resume = Object.keys(rep).filter((k) => rep[k]).map((k) => '<p><strong>' + k.replace(/</g, '&lt;') + ' :</strong> ' + rep[k].replace(/</g, '&lt;').replace(/\\n/g, '<br>') + '</p>').join('');
  const ins = await wixData.insert('PropositionsArticles', { title: titre.slice(0, 300), memberId: mb.id, email: mb.email, statut: 'nouvelle', domaine: rep['Domaine'] || '', auteur: rep['Nom complet, tel qu’il doit apparaître'] || mb.nom || '', reponses: rep, resume, portrait: portrait || undefined, photos }, OPTS);
  return { ok: true, id: ins._id, images: (portrait ? 1 : 0) + photos.length };
});

export const getMemberDashboard`;
if (!s.includes('async function prefsDe(')) rep('export const getMemberDashboard', helpers);
rep("    offresDe(m.id),\n    documentsDe(m.id)\n  ]);", "    offresDe(m.id),\n    documentsDe(m.id),\n    prefsDe(m.id),\n    groupesDe(m.id),\n    membresASuivre(m.id),\n    catOffres()\n  ]);");
rep("classement, demandes, mesOffres, documents] = await Promise.all([", "classement, demandes, mesOffres, documents, prefs, groupes, aSuivre, offresCat] = await Promise.all([");
rep("    opportunitesRecentes(6),\n    offresActives(),\n    etudesRevendiquees(m.id),", "    opportunitesRecentes(100),\n    offresActives(),\n    etudesRevendiquees(m.id),");
rep("return { type: 'membre', classement, demandes, mesOffres, activite, documents,", "return { type: 'membre', classement, demandes, mesOffres, activite, documents, prefs, groupes, aSuivre, offresCat,");
// Classement : respecter le choix « Apparaître dans le classement ».
rep("    const rang = liste.findIndex((x) => x.memberId === memberId);", "    const masques = await membresMasques();\n    liste.forEach((x) => { if (masques.has(x.memberId) && x.memberId !== memberId) x.nom = 'Chercheur HSA'; });\n    const rang = liste.findIndex((x) => x.memberId === memberId);");
window.__hsaBackendAvant3 = avant;
m.setValue(s);
({ avant: avant.length, apres: m.getValue().length, ok: m.getValue().includes('membresASuivre(m.id)') });
