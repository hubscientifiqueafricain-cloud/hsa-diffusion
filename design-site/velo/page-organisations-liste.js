// Page « Organisations (Liste) » : 24 fiches au chargement, les suivantes
// arrivent automatiquement quand on approche du bas de la liste.
$w.onReady(function () {
  let enCours = false;
  $w('#listRepeater').onItemReady(($item, itemData, index) => {
    $item('#container1').onViewportEnter(async () => {
      const ds = $w('#dynamicDataset');
      const affiches = $w('#listRepeater').data.length;
      if (enCours || index < affiches - 4 || affiches >= ds.getTotalCount()) return;
      enCours = true;
      try { await ds.loadMore(); } catch (e) { console.error('Organisations', e); }
      enCours = false;
    });
  });
});
