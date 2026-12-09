// Code de la page « Programme Jeunes Chercheurs Africains » (/jeunes-chercheurs)
// L'élément « Intégrer HTML » s'appelle #jcHtml. Les inscriptions vont dans la collection InscriptionsJeunesChercheurs.
// Étapes reçues : inscription (formulaire rempli), paiement (clic « J'ai payé »), capture (capture envoyée).
import wixData from 'wix-data';
import wixLocationFrontend from 'wix-location-frontend';
import wixWindowFrontend from 'wix-window-frontend';
import { contacts } from 'wix-crm-frontend';
import { enregistrerCapture } from 'backend/jeunesChercheurs.web';

const CHAMPS = ['prenom', 'nom', 'naissance', 'whatsapp', 'email', 'pays', 'ville', 'niveau', 'universite',
  'discipline', 'sujet', 'motivation', 'taille', 'code', 'source', 'numeroPaiement', 'reference', 'cohorte'];

function pixel(evenement, params) {
  try { wixWindowFrontend.trackEvent(evenement, params || {}); } catch (e) { console.error(e); }
}

$w.onReady(function () {
  const q = wixLocationFrontend.query || {};
  const nettoyer = (c) => String(c || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30);
  const codeLien = nettoyer(q.equipe) || nettoyer(q.code);
  const campagne = [q.utm_source, q.utm_campaign, q.utm_content].filter(Boolean).join(' / ');
  const html = $w('#jcHtml');
  const envoyerCode = () => { if (codeLien) { try { html.postMessage({ type: 'hsa-code', code: codeLien }); } catch (e) { console.error(e); } } };
  envoyerCode();
  setTimeout(envoyerCode, 2000);

  html.onMessage(async (event) => {
    const d = event.data || {};
    if (d.type === 'hsa-pret') { envoyerCode(); return; }
    if (d.type === 'hsa-open') { wixLocationFrontend.to(d.url); return; }
    if (d.type === 'hsa-scroll') { wixWindowFrontend.scrollTo(0, d.offset || 0); return; }
    if (d.type !== 'hsa-jeunes-chercheurs') { return; }

    const fiche = { etape: d.etape, montant: 10000 };
    CHAMPS.forEach((k) => { fiche[k] = String(d[k] || '').slice(0, 2000); });
    if (campagne) { fiche.source = [fiche.source, campagne].filter(Boolean).join(' · '); }
    fiche.statutPaiement = d.etape === 'capture' ? 'Capture envoyée, à vérifier' : (d.etape === 'paiement' ? 'Paiement déclaré' : 'Inscription, paiement en attente');

    if (d.etape === 'inscription') {
      pixel('Lead', { content_name: 'Programme Jeunes Chercheurs Africains' });
      contacts.appendOrCreateContact({
        name: { first: fiche.prenom, last: fiche.nom },
        emails: fiche.email ? [{ email: fiche.email }] : [],
        phones: fiche.whatsapp ? [{ tag: 'MOBILE', phone: fiche.whatsapp }] : []
      }).catch((e) => console.error(e));
    }
    if (d.etape === 'paiement') {
      pixel('InitiateCheckout', { content_name: 'Kit Programme Jeunes Chercheurs Africains', value: 10000, currency: 'XOF' });
    }

    if (d.etape === 'capture') {
      try {
        if (d.image) { fiche.capture = await enregistrerCapture(d.image, (fiche.prenom + '-' + fiche.nom) || 'capture'); }
      } catch (e) {
        console.error(e);
        fiche.statutPaiement = 'Capture non reçue : demander sur WhatsApp';
      }
      try {
        await wixData.insert('InscriptionsJeunesChercheurs', fiche);
        html.postMessage({ type: fiche.capture ? 'hsa-jc-ok' : 'hsa-jc-erreur' });
      } catch (e) {
        console.error(e);
        html.postMessage({ type: 'hsa-jc-erreur' });
      }
      return;
    }
    wixData.insert('InscriptionsJeunesChercheurs', fiche).catch((e) => console.error(e));
  });
});
