

// Revendication d'une fiche organisation : réservée aux membres Premium (Pass Premium actif). Ajout du 2 déc. 2026.
export const revendiquerOrganisation = webMethod(Permissions.SiteMember, async (a) => {
  const m = await me();
  const ficheId = String((a && a.ficheId) || '');
  if (!ficheId) throw new Error('Fiche introuvable.');
  if (m.id !== '3126f788-7a1c-49e0-9ba2-2bb299deac0f') {
    const list = await mesCommandes(m.id);
    const ok = (list || []).some((x) => x.planId === PREMIUM_PLAN_ID && x.status === 'ACTIVE');
    if (!ok) throw new Error('La revendication d’une organisation est réservée aux membres Premium. Active ton Pass Premium sur ' + SITE + '/chercheurs-premium');
  }
  const fiche = await wixData.get('Organisations', ficheId, OPTS);
  if (!fiche) throw new Error('Fiche introuvable.');
  const deja = await wixData.query('RevendicationsOrganisations').eq('ficheId', ficheId).eq('memberId', m.id).find(OPTS);
  if (deja.items.length) throw new Error('Vous avez déjà revendiqué cette organisation. HSA traite votre demande.');
  const f = (a && a.donnees) || {};
  const t = (v, n) => String(v || '').slice(0, n);
  await wixData.insert('RevendicationsOrganisations', {
    title: fiche.title, ficheId, ficheSlug: fiche['link-organisations-title'] || '', memberId: m.id,
    nom: t(f.nom, 120), fonction: t(f.fonction, 120), email: t(f.email, 160), telephone: t(f.telephone, 40),
    preuve: t(f.preuve, 2000), statut: 'en attente'
  }, OPTS);
  return { ok: true };
});
