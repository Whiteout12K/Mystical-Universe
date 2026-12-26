// The hub's filter panels are static; news cards are decorated by news.js.
(() => {
  const boxes = document.querySelectorAll('.character-filter-panel, .filter-dropdown-menu, .character-no-results');
  for (const box of boxes) {
    if (box.dataset.ornamented) continue;
    box.dataset.ornamented = 'true';
    for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
      const ornament = document.createElement('span');
      ornament.className = 'hub-ornament hub-ornament-' + corner;
      ornament.setAttribute('aria-hidden', 'true');
      box.append(ornament);
    }
  }
})();
