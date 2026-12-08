// Shared UI: sortable tables, row expand for raw alert text.
function table(el, cols, rows, limit = 100) { el._d = { cols, rows, limit, sk: null, asc: false }; drawT(el); }
function drawT(el) {
  const { rows, limit, sk, asc } = el._d;
  const cols = el._d.cols.filter(([key], index) => index < 2 || rows.some(row => row[key] != null && row[key] !== '' && row[key] !== 0));
  const sorted = sk ? [...rows].sort((a, b) => {
    const x = a[sk], y = b[sk];
    return (typeof x === 'number' || typeof y === 'number' ? (x ?? -1e18) - (y ?? -1e18) : String(x).localeCompare(String(y))) * (asc ? 1 : -1);
  }) : rows;
  el.innerHTML = '<table><thead><tr>' + cols.map(([key, label]) => `<th data-k="${key}">${label}${sk === key ? (asc ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr></thead><tbody>' +
    sorted.slice(0, limit).map(row => '<tr>' + cols.map(([key]) => {
      const value = row[key]; return typeof value === 'number' ? `<td class="num${value < 0 ? ' neg' : ''}">${fmt(value)}</td>` : `<td>${esc(value)}</td>`;
    }).join('') + '</tr>').join('') + '</tbody></table>' +
    (rows.length > limit ? `<p style="font-size:12px;color:var(--mute)">Showing ${limit} of ${rows.length}. Full list is in the Excel export.</p>` : '');
}
document.addEventListener('click', event => {
  const th = event.target.closest('th[data-k]');
  if (th) { const el = th.closest('.tbl'); if (!el._d) return; const d = el._d; d.asc = d.sk === th.dataset.k ? !d.asc : false; d.sk = th.dataset.k; drawT(el); }
  const row = event.target.closest('tr.rec');
  if (row) {
    const next = row.nextElementSibling;
    if (next?.classList.contains('det')) next.remove();
    else row.insertAdjacentHTML('afterend', `<tr class="det"><td class="raw" colspan="20">${esc(ROWS[+row.dataset.i].raw)}</td></tr>`);
  }
});
