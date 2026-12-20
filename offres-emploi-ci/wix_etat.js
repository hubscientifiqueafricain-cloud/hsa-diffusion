// Corps de fonction pour ExecuteWixAPI (siteId 57eee5dd-c841-4dd0-bed9-bb4b17c73aac), lecture seule.
// Liste les offres de la page Emploi (clé source, titre, employeur, date limite) pour reconstruire le
// registre anti-doublon, plus l'usage CMS du site. Le remplissage « pad » force l'outil à enregistrer
// la réponse dans un fichier, que registre_depuis_cms.py lit.
async () => {
  const COL = "Ajouterunepublication";
  const offres = [];
  let offset = 0;
  for (;;) {
    const q = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/query", body: {
      dataCollectionId: COL,
      query: { paging: { limit: 1000, offset }, fields: ["cleSource", "title_fld", "nomDeLinstitution", "dateDeFin"] } } });
    const items = q.data.dataItems || [];
    items.forEach(i => offres.push({ cle: i.data.cleSource || "", titre: i.data.title_fld || "",
      employeur: i.data.nomDeLinstitution || "", fin: (i.data.dateDeFin && i.data.dateDeFin.$date) || "" }));
    if (items.length < 1000) break;
    offset += 1000;
  }
  const u = await wix.request({ method: "GET", url: "https://www.wixapis.com/wix-data/v1/site-data-usage/v1/site-data-usage?consistentRead=true" });
  const us = u.data.siteDataUsage;
  return { nb: offres.length, usage: us.totalUsedLive.items, limite: us.itemCountLimit, offres, pad: "x".repeat(60000) };
}
