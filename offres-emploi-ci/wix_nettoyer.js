// Corps de fonction pour ExecuteWixAPI (siteId 57eee5dd-c841-4dd0-bed9-bb4b17c73aac).
// Supprime de la collection Ajouterunepublication (page Emploi) chaque offre dont la date limite (dateDeFin)
// est passée, pour libérer le quota CMS. Renvoie les clés supprimées et l'usage CMS du site.
async () => {
  const COL = "Ajouterunepublication";
  const debutJour = new Date(); debutJour.setUTCHours(0, 0, 0, 0);
  const aSuppr = [];
  let offset = 0;
  for (;;) {
    const q = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/query", body: {
      dataCollectionId: COL,
      query: { filter: { dateDeFin: { $lt: { $date: debutJour.toISOString() } } }, paging: { limit: 1000, offset }, fields: ["cleSource", "dateDeFin"] } } });
    const items = q.data.dataItems || [];
    items.forEach(i => aSuppr.push({ id: i.id, cle: i.data.cleSource || "", fin: i.data.dateDeFin }));
    if (items.length < 1000) break;
    offset += 1000;
  }
  let ok = 0; const err = [];
  for (let i = 0; i < aSuppr.length; i += 1000) {
    const r = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/bulk/items/remove", body: {
      dataCollectionId: COL, dataItemIds: aSuppr.slice(i, i + 1000).map(x => x.id) } });
    (r.data.results || []).forEach(x => (x.itemMetadata && x.itemMetadata.success) ? ok++ : err.push(x.itemMetadata && x.itemMetadata.id));
  }
  const u = await wix.request({ method: "GET", url: "https://www.wixapis.com/wix-data/v1/site-data-usage/v1/site-data-usage?consistentRead=true" });
  const us = u.data.siteDataUsage;
  const c = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/count", body: { dataCollectionId: COL } });
  return { supprimees: ok, erreurs: err, cles: aSuppr.map(x => x.cle), restantes: c.data.totalCount, usageSite: us.totalUsedLive.items + " / " + us.itemCountLimit };
}
