// Page "Mon espace HSA" (membres uniquement) — code de la page
// Élément requis sur la page : un élément "HTML intégré" avec l'ID html1
import { getMemberDashboard, enregistrerPreferences, proposerArticle, chercherOrganisations } from 'backend/hsaDashboard.web';
import wixLocationFrontend from 'wix-location-frontend';
import { authentication } from 'wix-members-frontend';
import wixWindowFrontend from 'wix-window-frontend';

let donnees = null;
const APPELS = { prefs: enregistrerPreferences, article: proposerArticle, orgs: chercherOrganisations };

$w.onReady(async function () {
  const html = $w('#html1');
  html.onMessage(async (event) => {
    const d = event.data || {};
    if (d.action === 'ready' && donnees) html.postMessage(donnees);
    if (d.action === 'go' && d.url) wixLocationFrontend.to(d.url);
    if (d.action === 'rpc' && APPELS[d.fn]) {
      try {
        const r = await APPELS[d.fn](d.args);
        html.postMessage({ type: 'rpc', id: d.id, ok: true, r });
      } catch (e) {
        html.postMessage({ type: 'rpc', id: d.id, ok: false, err: (e && e.message) || 'Erreur' });
      }
    }
  });
  if (!authentication.loggedIn()) {
    authentication.promptLogin({ mode: 'login' });
    return;
  }
  try {
    donnees = await getMemberDashboard(wixWindowFrontend.formFactor);
  } catch (e) {
    donnees = { type: 'erreur', message: 'Impossible de charger votre tableau de bord. Réessayez dans un instant.' };
  }
  html.postMessage(donnees);
});
