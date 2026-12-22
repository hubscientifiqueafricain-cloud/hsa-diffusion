// Corps de fonction pour ExecuteWixAPI (siteId 57eee5dd-c841-4dd0-bed9-bb4b17c73aac).
// Remplacer MEDIA_ID par l'id Wix du PNG produit par emballer.py (ex. 3126f7_xxx~mv2.png), puis exécuter.
// Insère les fiches du lot dans la collection Ajouterunepublication (page Emploi), puis complète les données
// structurées (URL de chaque fiche) et renvoie {cle: id} pour le registre.
async () => {
  const MEDIA_ID = "MEDIA_ID";
  const COL = "Ajouterunepublication";
  const SITE = "https://www.hubscientifiqueafricain.com";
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
      const z = d.indexOf(0);
      charge = new TextDecoder("latin1").decode(d.subarray(z + 1));
      break;
    }
    pos += 12 + len;
  }
  if (!charge) throw new Error("bloc lot introuvable dans le PNG");
  const gz = atob(charge);
  const gzb = new Uint8Array(gz.length);
  for (let i = 0; i < gz.length; i++) gzb[i] = gz.charCodeAt(i);
  const flux = new Blob([gzb]).stream().pipeThrough(new DecompressionStream("gzip"));
  const lot = JSON.parse(await new Response(flux).text());
  // Anti-doublon côté CMS : clés déjà présentes.
  const deja = new Set();
  let offset = 0;
  for (;;) {
    const q = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/query", body: {
      dataCollectionId: COL, query: { paging: { limit: 1000, offset }, fields: ["cleSource"] } } });
    const items = q.data.dataItems || [];
    items.forEach(i => i.data.cleSource && deja.add(i.data.cleSource));
    if (items.length < 1000) break;
    offset += 1000;
  }
  // Depuis le 22 déc. 2026, les offres de plus d'une heure sont rangées par paquets dans EmploiStock
  // (champ donnees = JSON des fiches, chaque fiche a sa clé dans « cle ») : les compter aussi.
  const st = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/query", body: {
    dataCollectionId: "EmploiStock", query: { filter: { genre: "fiches" }, paging: { limit: 1000 } } } });
  (st.data.dataItems || []).forEach(i => { JSON.parse(i.data.donnees || "[]").forEach(f => f.cle && deja.add(f.cle)); });
  const aInserer = lot.filter(x => !deja.has(x.cle));
  const res = { lot: lot.length, deja: lot.length - aInserer.length, inserees: {}, erreurs: [] };
  for (let i = 0; i < aInserer.length; i += 100) {
    const part = aInserer.slice(i, i + 100);
    const r = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/bulk/items/insert", body: {
      dataCollectionId: COL, dataItems: part.map(x => ({ data: x.data })), returnEntity: true } });
    (r.data.results || []).forEach((it, k) => {
      const md = it.itemMetadata || {};
      if (md.success) res.inserees[part[k].cle] = { id: md.id, item: it.dataItem };
      else res.erreurs.push({ cle: part[k].cle, err: md.error && md.error.description });
    });
  }
  // Relire les liens de page puis compléter le JSON-LD (JobPosting + fil d'Ariane) avec l'URL réelle.
  const ids = Object.values(res.inserees).map(v => v.id);
  const liens = {};
  for (let i = 0; i < ids.length; i += 100) {
    const q = await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/items/query", body: {
      dataCollectionId: COL, query: { filter: { _id: { $in: ids.slice(i, i + 100) } }, paging: { limit: 100 } } } });
    (q.data.dataItems || []).forEach(it => { liens[it.id] = it.data; });
  }
  const maj = [];
  for (const [cle, v] of Object.entries(res.inserees)) {
    const d = liens[v.id];
    if (!d) continue;
    const chemin = d["link-ajout-opportunite-title_fld"] || "";
    const url = chemin ? SITE + chemin : "";
    const liste = d["link-ajout-opportunite-all"] ? SITE + d["link-ajout-opportunite-all"].replace(/\/$/, "") : SITE + "/ajout-opportunite";
    let jp = {};
    try { jp = JSON.parse(d.seoJsonLd || "{}"); } catch (e) {}
    delete jp["@context"];
    if (url) jp.url = url;
    const graphe = { "@context": "https://schema.org", "@graph": [
      Object.assign({ "@type": "JobPosting" }, jp),
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Accueil", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: "Emploi", item: liste },
        { "@type": "ListItem", position: 3, name: d.title_fld, item: url || liste } ] } ] };
    const data = Object.assign({}, d, { seoJsonLd: JSON.stringify(graphe) });
    maj.push({ id: v.id, data });
    res.inserees[cle] = { id: v.id, url };
  }
  for (let i = 0; i < maj.length; i += 100) {
    await wix.request({ method: "POST", url: "https://www.wixapis.com/data/v2/bulk/items/update", body: {
      dataCollectionId: COL, dataItems: maj.slice(i, i + 100) } });
  }
  res.nb = Object.keys(res.inserees).length;
  return res;
}
