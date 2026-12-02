// Page « Revendiquer une organisation » (/revendiquer-une-organisation?fiche=<id de la fiche>)
// La revendication est réservée aux membres Premium : la vérification se fait côté serveur (revendiquerOrganisation).
import wixLocationFrontend from 'wix-location-frontend';
import wixData from 'wix-data';
import { authentication, currentMember } from 'wix-members-frontend';
import { revendiquerOrganisation } from 'backend/hsaDashboard.web';

let ctx = { kind: 'organisation', title: '', postId: '', slug: '' };

async function envoyerInit() {
  const logged = authentication.loggedIn();
  let name = '', email = '';
  if (logged) {
    const m = await currentMember.getMember({ fieldsets: ['FULL'] }).catch(() => null);
    if (m) {
      name = [m.contactDetails?.firstName, m.contactDetails?.lastName].filter(Boolean).join(' ') || m.profile?.nickname || '';
      email = m.loginEmail || '';
    }
  }
  $w('#html1').postMessage({ type: 'init', kind: ctx.kind, title: ctx.title, logged, name, email });
}

$w.onReady(async function () {
  const id = wixLocationFrontend.query.fiche || '';
  if (id) {
    const r = await wixData.query('Organisations').eq('_id', id).find().catch(() => null);
    if (r && r.items.length) {
      ctx.title = r.items[0].title;
      ctx.postId = r.items[0]._id;
      ctx.slug = r.items[0]['link-organisations-title'] || '';
    }
  }
  authentication.onLogin(() => envoyerInit());
  $w('#html1').onMessage(async (ev) => {
    const d = ev.data || {};
    if (d.type === 'ready') return envoyerInit();
    if (d.type === 'login') return authentication.promptLogin({ mode: 'signup' }).catch(() => {});
    if (d.type === 'submit') {
      try {
        if (!authentication.loggedIn()) throw new Error('Connectez-vous pour envoyer votre revendication.');
        await revendiquerOrganisation({ ficheId: ctx.postId, donnees: d.data || {} });
        $w('#html1').postMessage({ type: 'done' });
      } catch (e) {
        $w('#html1').postMessage({ type: 'error', message: e.message });
      }
    }
  });
  envoyerInit();
});
