export function enhanceResponsiveTables(root: ParentNode = document) {
  const tables = Array.from(root.querySelectorAll('table')) as HTMLTableElement[];
  tables.forEach((table) => {
    table.classList.add('responsive-data-table');
    const headers = Array.from(table.querySelectorAll('thead th')).map((th) => (th.textContent || '').trim());
    if (!headers.length) return;
    Array.from(table.querySelectorAll('tbody tr')).forEach((row) => {
      Array.from(row.querySelectorAll('td')).forEach((cell, index) => {
        if (!cell.getAttribute('data-label')) {
          cell.setAttribute('data-label', headers[index] || 'Detail');
        }
      });
    });
  });
}

export function installResponsiveTableObserver() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const run = () => enhanceResponsiveTables(document);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList' && mutation.addedNodes.length) {
        run();
        break;
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
