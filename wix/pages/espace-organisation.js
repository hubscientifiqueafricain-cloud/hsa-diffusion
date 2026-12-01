// Pages "Espace Organisation" (ybbrx) et "Mon organisation" (whime) — code de la page
// Élément requis : un élément "HTML intégré" avec l'ID html1 (contenu : wix/org/espace-organisation-WIX.html)
import { getEspaceOrganisation, orgSave, orgContenu, orgGestionnaire, orgTalents, orgDemande } from 'backend/hsaOrganisation.web';
import { enregistrerPreferences, chercherOrganisations } from 'backend/hsaDashboard.web';
import wixLocationFrontend from 'wix-location-frontend';
import { authentication } from 'wix-members-frontend';

const PAGE = (wixLocationFrontend.path || []).join("/").includes("mon-organisation") ? "page" : "";
let donnees = null;
const APPELS = { orgSave, orgContenu, orgGestionnaire, orgTalents, orgDemande, prefs: enregistrerPreferences, orgs: chercherOrganisations };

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
    authentication.onLogin(() => wixLocationFrontend.to(wixLocationFrontend.url));
    return;
  }
  try {
    donnees = await getEspaceOrganisation();
    if (PAGE) donnees.page = PAGE;
  } catch (e) {
    donnees = { type: 'erreur', message: 'Impossible de charger votre espace organisation. Réessayez dans un instant.' };
  }
  html.postMessage(donnees);
});
