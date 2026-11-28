// Phone view shows every table row as a card. Each cell gets its column name (data-label)
// from the table header, so the card can show "Status: On", "Clicks: 3" and so on.
function label(root = document) {
  for (const table of root.querySelectorAll('table')) {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    for (const tr of table.querySelectorAll('tbody tr')) {
      let col = 0;
      for (const td of tr.children) {
        const span = td.colSpan || 1;
        const text = span > 1 ? '' : heads[col] || '';
        if (td.getAttribute('data-label') !== text) td.setAttribute('data-label', text);
        if (span > 1) td.classList.add('full');
        col += span;
      }
    }
  }
}

let queued = false;
new MutationObserver(() => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    label();
  });
}).observe(document.documentElement, { childList: true, subtree: true });
