// Corps de fonction pour ExecuteWixAPI (siteId 57eee5dd-c841-4dd0-bed9-bb4b17c73aac).
// Remplacer PAQUETS par la liste des ids Wix des PNG produits par emballer.py à partir d'un JSON
// {cle_employeur: base64 du JPEG 1200x900}. Envoie chaque vignette dans la médiathèque et renvoie
// {cle_employeur: "wix:image://v1/..."} à fusionner dans logos-wix.json.
async () => {
  const PAQUETS = PAQUETS_IDS;
  const PREFIXE = "emploi-vignette-";  // nom des fichiers vignettes dans la médiathèque
  const lire = async (id) => {
    const img = await wix.request({ method: "GET", url: "https://static.wixstatic.com/media/" + id, responseType: "base64" });
    const bin = atob(img.data);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    let pos = 8;
    while (pos < u8.length) {
      const len = (u8[pos] << 24 | u8[pos + 1] << 16 | u8[pos + 2] << 8 | u8[pos + 3]) >>> 0;
      const typ = String.fromCharCode(u8[pos + 4], u8[pos + 5], u8[pos + 6], u8[pos + 7]);
      if (typ === "tEXt") {
        const d = u8.subarray(pos + 8, pos + 8 + len);
        const z = d.indexOf(0);
        const gz = atob(new TextDecoder("latin1").decode(d.subarray(z + 1)));
        const gzb = new Uint8Array(gz.length);
        for (let i = 0; i < gz.length; i++) gzb[i] = gz.charCodeAt(i);
        const flux = new Blob([gzb]).stream().pipeThrough(new DecompressionStream("gzip"));
        return JSON.parse(await new Response(flux).text());
      }
      pos += 12 + len;
    }
    throw new Error("paquet illisible " + id);
  };
  // Reprise : les vignettes déjà présentes dans la médiathèque ne sont pas renvoyées. L'appel s'arrête
  // après ~45 s (limite de l'outil) : le relancer jusqu'à ce que « reste » vaille 0.
  const res = {}, erreurs = {};
  const debut = Date.now();
  let fichiers = [], curseur = null;
  for (let p = 0; p < 5; p++) {
    const l = await wix.request({ method: "GET", url: "https://www.wixapis.com/site-media/v1/files?paging.limit=100" + (curseur ? "&paging.cursor=" + encodeURIComponent(curseur) : "") });
    fichiers = fichiers.concat(l.data.files || []);
    curseur = l.data.nextCursor && l.data.nextCursor.cursors && l.data.nextCursor.cursors.next;
    if (!curseur) break;
  }
  for (const x of fichiers) {
    const m = x.displayName.startsWith(PREFIXE) && /^(.+)\.jpg$/.exec(x.displayName.slice(PREFIXE.length));
    if (m && !res[m[1]]) res[m[1]] = "wix:image://v1/" + x.id + "/" + x.displayName + "#originWidth=1200&originHeight=900";
  }
  let reste = 0;
  for (const id of PAQUETS) {
    if (Date.now() - debut > 40000) { reste++; continue; }
    const paquet = await lire(id);
    const aFaire = Object.entries(paquet).filter(([cle]) => !res[cle]);
    // Envois par groupes de 6 en parallèle.
    for (let k = 0; k < aFaire.length; k += 6) {
      if (Date.now() - debut > 40000) { reste += aFaire.length - k; break; }
      await Promise.allSettled(aFaire.slice(k, k + 6).map(async ([cle, b64]) => {
        try {
          const corps = {
            mimeType: "image/jpeg",
            fileName: PREFIXE + cle + ".jpg"
          };
          const g = await wix.request({ method: "POST", url: "https://www.wixapis.com/site-media/v1/files/generate-upload-url", body: corps });
          const bin = atob(b64);
          const u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          const put = await wix.request({ method: "PUT", url: g.data.uploadUrl, body: u8, headers: { "Content-Type": "image/jpeg" } });
          const f = (put.data && put.data.file) || put.data;
          res[cle] = "wix:image://v1/" + f.id + "/" + f.displayName + "#originWidth=1200&originHeight=900";
        } catch (e) {
          erreurs[cle] = String(e).slice(0, 200);
        }
      }));
    }
  }
  if (reste) return { reste, faits: Object.keys(res).length, erreurs };
  // Les paquets ne servent plus : on les retire de la médiathèque.
  const del = {
    fileIds: PAQUETS,
    permanent: true
  };
  await wix.request({ method: "POST", url: "https://www.wixapis.com/site-media/v1/bulk/files/delete", body: del });
  return { reste: 0, n: Object.keys(res).length, res, erreurs };
}
