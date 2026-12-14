// Page « Boussole de valorisation » : reçoit les messages du diagnostic (#html1).
import wixLocation from 'wix-location';
import { enregistrerBoussole } from 'backend/boussole.web';

$w.onReady(function () {
  $w('#html1').onMessage((event) => {
    const d = event.data || {};
    if (d.type === 'hsa-boussole') {
      enregistrerBoussole(d).catch((e) => console.error('Boussole', e));
    } else if (d.type === 'hsa-boussole-scroll') {
      $w('#html1').scrollTo();
    } else if (d.type === 'hsa-open' && typeof d.url === 'string' && /^https:\/\//.test(d.url)) {
      wixLocation.to(d.url);
    }
  });
});
