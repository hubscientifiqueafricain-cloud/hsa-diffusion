// Corps de fonction pour ExecuteWixAPI (siteId 57eee5dd-c841-4dd0-bed9-bb4b17c73aac).
// Remplacer MEDIA_ID par l'id Wix du PNG produit par emballer.py à partir d'une liste [{cle, data}]
// (fiches régénérées par fiches.py). Met à jour les fiches déjà en ligne de même cleSource, en gardant
// leur identifiant et l'URL de page déjà inscrite dans les données structurées, puis supprime le PNG.
async () => {
  const MEDIA_ID = "MEDIA_ID";
  const COL = "Ajouterunepublication";
  const img = await wix.request({ method: "GET", url: "https://static.wixstatic.com/media/" + MEDIA_ID, responseType: "base64" });
  const bin = atob(img.data);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  let pos = 8, charge = null;
  while (pos < u8.length) {
    const len = (u8[pos] << 24 | u8[pos + 1] << 16 | u8[pos + 2] << 8 | u8[pos + 3]) >>> 0;
    const typ = String.fromCharCode(u8[pos + 4], u8[pos + 5], u8[pos + 6], u8[pos + 7]);
    if (typ === "tEXt") {
      const d = u8.subarray(pos + 8, pos + 8 + len);
      charge = new TextDecoder("latin1").decode(d.subarray(d.indexOf(0) + 1));
      break;
    }
    pos += 12 + len;
  }
  const gz = atob(charge);
  const gzb = new Uint8Array(gz.length);
  for (let i = 0; i < gz.length; i++) gzb[i] = gz.charCodeAt(i);
  const flux = new Blob([gzb]).stream().pipeThrough(new DecompressionStream("gzip"));
  const lot = JSON.parse(await new Response(flux).text());
  const parCle = new Map(lot.map(x => [x.cle, x.data]));
  const existants = [];
  let offset = 0;
  for (;;) {
    const q = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/query", body: {
      dataCollectionId: COL, query: { paging: { limit: 1000, offset } } } });
    const items = q.data.dataItems || [];
    items.forEach(i => parCle.has(i.data.cleSource) && existants.push(i));
    if (items.length < 1000) break;
    offset += 1000;
  }
  const maj = existants.map(i => {
    const neuf = { ...parCle.get(i.data.cleSource) };
    try {
      const ancien = JSON.parse(i.data.seoJsonLd || "{}");
      if (ancien.url) {
        const jp = JSON.parse(neuf.seoJsonLd);
        jp.url = ancien.url;
        neuf.seoJsonLd = JSON.stringify(jp);
      }
    } catch (e) {}
    // Les champs de lien de page (link-…) sont repris tels quels : l'adresse des fiches déjà indexées
    // ne bouge pas, même si le titre change (ex. nom de l'organisation passé en majuscules).
    const liens = Object.fromEntries(Object.entries(i.data).filter(([k]) => k.startsWith("link-")));
    return { id: i.id, data: { ...i.data, ...neuf, ...liens } };
  });
  let ok = 0;
  const erreurs = [];
  for (let k = 0; k < maj.length; k += 50) {
    const body = {
      dataCollectionId: COL,
      dataItems: maj.slice(k, k + 50),
      returnEntity: false
    };
    const r = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/bulk/items/update", body });
    (r.data.results || []).forEach(x => x.itemMetadata && x.itemMetadata.success ? ok++ : erreurs.push(x.itemMetadata && x.itemMetadata.error));
  }
  const del = {
    fileIds: [MEDIA_ID],
    permanent: true
  };
  await wix.request({ method: "POST", url: "https://www.wixapis.com/site-media/v1/bulk/files/delete", body: del });
  return { lot: lot.length, trouves: existants.length, ok, erreurs: erreurs.slice(0, 5) };
}
