// backend/jeunesChercheurs.web.js
// Enregistre la capture de paiement envoyée depuis la page /jeunes-chercheurs
// dans le gestionnaire de médias (dossier « inscriptions-jeunes-chercheurs ») et renvoie son adresse Wix.
import { Permissions, webMethod } from 'wix-web-module';
import { mediaManager } from 'wix-media-backend';

export const enregistrerCapture = webMethod(Permissions.Anyone, async (dataUrl, nom) => {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) {
    throw new Error('Image invalide');
  }
  const octets = Buffer.from(m[2], 'base64');
  if (octets.length > 4 * 1024 * 1024) {
    throw new Error('Image trop lourde');
  }
  const propre = String(nom || 'capture').normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 60) || 'capture';
  const fichier = await mediaManager.upload(
    '/inscriptions-jeunes-chercheurs',
    octets,
    propre + '-' + Date.now() + '.jpg',
    {
      mediaOptions: { mimeType: m[1], mediaType: 'image' },
      metadataOptions: { isPrivate: false, isVisitorUpload: true }
    }
  );
  return fichier.fileUrl;
});
