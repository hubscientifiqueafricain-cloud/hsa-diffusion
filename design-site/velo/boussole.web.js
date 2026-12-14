// Boussole de valorisation : enregistre chaque diagnostic dans la collection
// « Boussole : résultats », crée ou complète le contact du prospect,
// puis prévient l'équipe HSA (tableau de bord et application mobile Wix).
import { Permissions, webMethod } from 'wix-web-module';
import wixData from 'wix-data';
import { contacts, notifications } from 'wix-crm-backend';

const COLLECTION = 'BoussoleResultats';
const LIEN_RESULTATS = 'https://manage.wix.com/dashboard/57eee5dd-c841-4dd0-bed9-bb4b17c73aac/database/data/BoussoleResultats';

function txt(v, max) {
  return String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max || 300);
}

export const enregistrerBoussole = webMethod(Permissions.Anyone, async (data) => {
  const p = (data && data.profil) || {};
  const score = Math.max(0, Math.min(100, Math.round(Number(data && data.score) || 0)));
  const item = {
    prenom: txt(p.prenom, 80),
    nom: txt(p.nom, 80),
    whatsapp: txt(p.whatsapp, 40),
    email: txt(p.email, 120),
    niveau: txt(p.niveau, 60),
    discipline: txt(p.discipline, 120),
    titre: txt(p.titre, 300),
    score,
    statut: txt(data && data.statut, 60),
    dimensions: txt(data && data.dimensions, 600),
    voies: txt(data && data.voies, 300),
    objectif: txt(data && data.objectif, 120)
  };
  if (!item.prenom || !item.whatsapp) return { ok: false, raison: 'profil incomplet' };

  const saved = await wixData.insert(COLLECTION, item, { suppressAuth: true });

  try {
    const info = { name: { first: item.prenom, last: item.nom || undefined }, phones: [{ phone: item.whatsapp }] };
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item.email)) info.emails = [{ email: item.email }];
    await contacts.appendOrCreateContact(info);
  } catch (e) { console.error('Boussole contact', e); }

  try {
    await notifications.notify(
      item.prenom + ' ' + item.nom + ' (' + item.niveau + (item.discipline ? ', ' + item.discipline : '') + ') : ' +
        item.score + '/100, ' + item.statut + '. WhatsApp ' + item.whatsapp + '. Objectif : ' + item.objectif + '.',
      ['Dashboard', 'Mobile'],
      { title: 'Nouvelle Boussole de valorisation', actionTitle: 'Voir les résultats', actionTarget: { url: LIEN_RESULTATS }, recipients: { role: 'All_Contributors' } }
    );
  } catch (e) { console.error('Boussole notification', e); }

  return { ok: true, id: saved._id };
});
