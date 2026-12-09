
// ===== Programme Jeunes Chercheurs Africains : page autonome + inscriptions =====
// GET  /_functions/jeunesChercheurs  -> la page (maquette validée, sans habillage Wix, affichage immédiat)
// POST /_functions/jeunesChercheurs  -> enregistre une étape (inscription, paiement, capture) dans InscriptionsJeunesChercheurs
import { ok as okJC, badRequest as badRequestJC, serverError as serverErrorJC } from 'wix-http-functions';
import { contacts as contactsJC } from 'wix-crm-backend';
import { mediaManager as mediaJC } from 'wix-media-backend';
import { PAGE_JC } from 'backend/jeunesChercheursPage';

const CHAMPS_JC = ['prenom', 'nom', 'naissance', 'whatsapp', 'email', 'pays', 'ville', 'niveau', 'universite',
  'discipline', 'sujet', 'motivation', 'taille', 'code', 'source', 'numeroPaiement', 'reference', 'cohorte'];

export function get_jeunesChercheurs(request) {
  return okJC({
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    body: PAGE_JC
  });
}

async function captureJC(dataUrl, nom) {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Image invalide');
  const octets = Buffer.from(m[2], 'base64');
  if (octets.length > 4 * 1024 * 1024) throw new Error('Image trop lourde');
  const propre = String(nom || 'capture').normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 60) || 'capture';
  const fichier = await mediaJC.upload('/inscriptions-jeunes-chercheurs', octets, propre + '-' + Date.now() + '.jpg',
    { mediaOptions: { mimeType: m[1], mediaType: 'image' }, metadataOptions: { isPrivate: false, isVisitorUpload: true } });
  return fichier.fileUrl;
}

export async function post_jeunesChercheurs(request) {
  const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  let d = null;
  try { d = JSON.parse(await request.body.text()); } catch (e) { d = null; }
  if (!d || d.type !== 'hsa-jeunes-chercheurs') return badRequestJC({ headers: H, body: { ok: false } });

  const fiche = { etape: String(d.etape || '').slice(0, 30), montant: 10000 };
  CHAMPS_JC.forEach((k) => { fiche[k] = String(d[k] || '').slice(0, 2000); });
  if (d.campagne) fiche.source = [fiche.source, String(d.campagne).slice(0, 200)].filter(Boolean).join(' · ');
  fiche.statutPaiement = fiche.etape === 'capture' ? 'Capture envoyée, à vérifier'
    : (fiche.etape === 'paiement' ? 'Paiement déclaré' : 'Inscription, paiement en attente');

  if (fiche.etape === 'inscription' && (fiche.email || fiche.whatsapp)) {
    const info = {
      name: { first: fiche.prenom, last: fiche.nom },
      emails: fiche.email ? [{ email: fiche.email }] : [],
      phones: fiche.whatsapp ? [{ tag: 'MOBILE', phone: fiche.whatsapp }] : []
    };
    try { await contactsJC.appendOrCreateContact(info); }
    catch (e) {
      try { await contactsJC.createContact(info, { allowDuplicates: false, suppressAuth: true }); } catch (e2) { console.error('contact JC', e2); }
    }
  }

  let capture = false;
  if (fiche.etape === 'capture') {
    try {
      if (d.image) { fiche.capture = await captureJC(d.image, fiche.prenom + '-' + fiche.nom); capture = true; }
    } catch (e) {
      console.error('capture JC', e);
      fiche.statutPaiement = 'Capture non reçue : demander sur WhatsApp';
    }
  }

  try { await wixData.insert('InscriptionsJeunesChercheurs', fiche, { suppressAuth: true }); }
  catch (e) { console.error('insert JC', e); return serverErrorJC({ headers: H, body: { ok: false } }); }
  return okJC({ headers: H, body: { ok: true, capture } });
}
