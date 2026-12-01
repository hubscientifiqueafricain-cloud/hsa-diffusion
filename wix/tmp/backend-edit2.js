const m = monaco.editor.getModels().find(x => x.uri.toString().endsWith('backend/hsaDashboard.web.js'));
let s = m.getValue();
const avant = s;
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error('ancre introuvable ou multiple : ' + a.slice(0, 60)); s = s.replace(a, b); };
if (!s.includes("from 'wix-forms.v2'")) {
  rep("import { getMonEspace } from 'backend/ambassadeur.web';", "import { getMonEspace } from 'backend/ambassadeur.web';\nimport { submissions } from 'wix-forms.v2';");
}
const helpers = `// ---- Graphiques réels de Mon espace (ajout du 1er déc. 2026, 2e partie) ----
// Classement : chercheurs ayant au moins une étude validée, classés par lectures de leurs études.
async function classementChercheurs(memberId) {
  return safe(async () => {
    const all = [];
    let res = await wixData.query('RevendicationsEtudes').limit(1000).find(OPTS);
    all.push(...res.items);
    while (res.hasNext()) { res = await res.next(); all.push(...res.items); }
    const vals = all.filter((it) => estEtudeValidee(it.statut) && it.memberId && it.postId);
    const ids = [...new Set(vals.map((v) => v.postId))];
    const vuesPost = {};
    for (let i = 0; i < ids.length; i += 100) {
      const r = await wixData.query('Blog/Posts').hasSome('_id', ids.slice(i, i + 100)).limit(100).find(OPTS);
      r.items.forEach((p) => { vuesPost[p._id] = { vues: p.viewCount || 0, likes: p.likeCount || 0 }; });
    }
    const parM = {};
    vals.forEach((v) => {
      const x = parM[v.memberId] || (parM[v.memberId] = { memberId: v.memberId, nom: '', niveau: v.niveau || '', posts: new Set() });
      if (v.nom && v.nom.length > x.nom.length && /\\s/.test(v.nom)) x.nom = v.nom;
      if (!x.nom) x.nom = v.nom || '';
      x.posts.add(v.postId);
    });
    const liste = Object.values(parM).map((x) => {
      const posts = [...x.posts];
      return { memberId: x.memberId, nom: x.nom, niveau: x.niveau, etudes: posts.length, vues: posts.reduce((a, id) => a + ((vuesPost[id] || {}).vues || 0), 0), likes: posts.reduce((a, id) => a + ((vuesPost[id] || {}).likes || 0), 0) };
    }).sort((a, b) => b.vues - a.vues);
    const rang = liste.findIndex((x) => x.memberId === memberId);
    const totVues = liste.reduce((a, x) => a + x.vues, 0), totEt = liste.reduce((a, x) => a + x.etudes, 0);
    return {
      total: liste.length,
      monRang: rang >= 0 ? rang + 1 : null,
      top: liste.slice(0, 8).map((x, k) => ({ rang: k + 1, nom: x.nom, niveau: x.niveau, etudes: x.etudes, vues: x.vues, moi: x.memberId === memberId })),
      moi: rang >= 0 ? { rang: rang + 1, nom: liste[rang].nom, niveau: liste[rang].niveau, etudes: liste[rang].etudes, vues: liste[rang].vues } : null,
      moyennes: { vuesParEtude: totEt ? Math.round(totVues / totEt) : 0, etudesParChercheur: liste.length ? Math.round(totEt / liste.length * 10) / 10 : 0 }
    };
  }, { total: 0, monRang: null, top: [], moi: null, moyennes: { vuesParEtude: 0, etudesParChercheur: 0 } });
}

// Demandes envoyées par le membre avec le formulaire « Devis » (partenariat, collaboration, valorisation…).
async function demandesDe(email) {
  if (!email) return [];
  return safe(async () => {
    const out = [];
    let res = await elevate(submissions.querySubmissionsByNamespace)().eq('namespace', 'wix.form_app.form').descending('_createdDate').limit(100).find();
    for (let page = 0; page < 5; page++) {
      (res.items || []).forEach((it) => {
        const vals = Object.values(it.submissions || {}).map((v) => (typeof v === 'string' ? v : ''));
        if (!vals.some((v) => v.trim().toLowerCase() === email)) return;
        const service = vals.find((v) => /^Membre\\s*·/.test(v)) || vals.find((v) => /partenariat|collaboration|valorisation|speaker|brevet|idée/i.test(v)) || 'Demande';
        out.push({ service: service.replace(/^Membre\\s*·\\s*/, ''), date: it._createdDate, statut: it.status || '' });
      });
      if (!res.hasNext || !res.hasNext()) break;
      res = await res.next();
    }
    return out;
  }, []);
}

// Offres proposées par le membre (articles du blog, catégorie « Offres »).
async function offresDe(memberId) {
  return safe(async () => {
    const c = await wixData.query('Blog/Categories').limit(100).find(OPTS);
    const cat = c.items.find((x) => /offre/i.test(x.label || x.title || '') || /offre/i.test(x.slug || ''));
    if (!cat) return [];
    const r = await wixData.query('Blog/Posts').eq('author', memberId).hasSome('categories', [cat._id]).descending('publishedDate').limit(20).find(OPTS);
    return r.items.map(postCard);
  }, []);
}

// Suivi des visites de Mon espace : une ligne par visite (au plus une par demi-heure).
// Sert aux courbes dans le temps, aux jours actifs et aux heures d'utilisation. Sans la collection, rien ne casse.
async function activiteDe(memberId, appareil, vues, likes) {
  return safe(async () => {
    const r = await wixData.query('ActiviteMembres').eq('memberId', memberId).descending('_createdDate').limit(1000).find(OPTS);
    let items = r.items;
    const der = items[0];
    if (!der || Date.now() - new Date(der._createdDate).getTime() > 30 * 60000) {
      const now = new Date();
      const ligne = { memberId, jour: now.toISOString().slice(0, 10), heure: now.getUTCHours(), appareil: String(appareil || ''), vues: vues || 0, likes: likes || 0 };
      const ins = await wixData.insert('ActiviteMembres', ligne, OPTS);
      items = [Object.assign({ _createdDate: now }, ins)].concat(items);
    }
    let moyJours = 0;
    try {
      const depuis = new Date(Date.now() - 30 * 86400000);
      const tous = await wixData.query('ActiviteMembres').ge('_createdDate', depuis).limit(1000).find(OPTS);
      const parM = {};
      tous.items.forEach((x) => { (parM[x.memberId] = parM[x.memberId] || new Set()).add(x.jour); });
      const ns = Object.values(parM).map((st) => st.size);
      moyJours = ns.length ? Math.round(ns.reduce((a, b) => a + b, 0) / ns.length * 10) / 10 : 0;
    } catch (e) {}
    return { suivi: true, visites: items.map((x) => ({ jour: x.jour, heure: x.heure, appareil: x.appareil, vues: x.vues, likes: x.likes })), moyJoursActifs30: moyJours };
  }, { suivi: false, visites: [], moyJoursActifs30: 0 });
}

// Citations des organisations du membre dans les articles HSA.
async function citations(nom) {
  if (!nom) return { nb: 0, vues: 0 };
  return safe(async () => {
    const r = await wixData.query('Blog/Posts').contains('plainContent', nom).limit(50).find(OPTS);
    return { nb: r.items.length, vues: r.items.reduce((a, p) => a + (p.viewCount || 0), 0) };
  }, { nb: 0, vues: 0 });
}

export const getMemberDashboard`;
if (!s.includes('async function classementChercheurs(')) rep('export const getMemberDashboard', helpers);
rep("export const getMemberDashboard = webMethod(Permissions.SiteMember, async () => {\n  const m = await me();", "export const getMemberDashboard = webMethod(Permissions.SiteMember, async (appareil) => {\n  const m = await me();");
rep("    evenementsAVenir()\n  ]);", "    evenementsAVenir(),\n    classementChercheurs(m.id),\n    demandesDe(m.email),\n    offresDe(m.id)\n  ]);");
rep("const [mesArticles, premium, mesRecus, opportunites, offres, etudes, ambassadeur, organisations, evenements] = await Promise.all([", "const [mesArticles, premium, mesRecus, opportunites, offres, etudes, ambassadeur, organisations, evenements, classement, demandes, mesOffres] = await Promise.all([");
rep("  const totaux = mesArticles.reduce((a, p) => ({ vues: a.vues + p.vues, likes: a.likes + p.likes, commentaires: a.commentaires + p.commentaires }), { vues: 0, likes: 0, commentaires: 0 });\n  return { type: 'membre',",
  "  const totaux = mesArticles.reduce((a, p) => ({ vues: a.vues + p.vues, likes: a.likes + p.likes, commentaires: a.commentaires + p.commentaires }), { vues: 0, likes: 0, commentaires: 0 });\n  const tousArts = mesArticles.concat(etudes.filter((e) => !mesArticles.some((a) => a.url === e.url)));\n  const [activite] = await Promise.all([\n    activiteDe(m.id, appareil, tousArts.reduce((a, p) => a + p.vues, 0), tousArts.reduce((a, p) => a + p.likes, 0)),\n    Promise.all(organisations.map(async (o) => { o.citations = await citations(o.nom); }))\n  ]);\n  return { type: 'membre', classement, demandes, mesOffres, activite,");
window.__hsaBackendAvant2 = avant;
m.setValue(s);
({ avant: avant.length, apres: m.getValue().length, ok: m.getValue().includes('classementChercheurs(m.id)') });
