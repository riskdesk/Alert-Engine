// Relum alerts: filter bar, date presets, filtering and filter summary.
const uniq = key => [...new Set(ALL.map(row => row[key]).filter(value => value != null && value !== ''))].sort((a,b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
function buildFilters() {
  const players = Object.entries(ALL.reduce((map, row) => (row.player && (map[row.player] = (map[row.player] || 0) + 1), map), {})).sort((a,b) => b[1]-a[1]).slice(0,3000);
  $('#bar').innerHTML = `<div class="pre"><button data-p="all">All data</button><button data-p="30">Last 30 days</button><button data-p="7">Last 7 days</button><button id="clr">Clear filters</button><span id="cnt" style="align-self:center;font-size:12px;color:var(--mute)"></span></div>` +
    `<label>Date from<input type="date" id="f_dfrom"></label><label>Date to<input type="date" id="f_dto"></label><label>Player ID<input id="f_player" list="plist" placeholder="Search…"><datalist id="plist">${players.map(p => `<option value="${esc(p[0])}">`).join('')}</datalist></label>` +
    SEL.map(([key,label]) => `<label>${label}<select id="f_${key}"><option value="">All</option>${uniq(key).map(value => `<option>${esc(value)}</option>`).join('')}</select></label>`).join('') +
    NUMF.map(([id,label]) => `<label>${label}<input type="number" id="f_${id}" step="any"></label>`).join('');
  $('#bar').oninput = $('#bar').onchange = () => { clearTimeout(window._t); window._t = setTimeout(apply, 200); };
  $('#bar').onclick = event => {
    const preset = event.target.dataset.p;
    if (event.target.id === 'clr') { $('#bar').querySelectorAll('input,select').forEach(input => input.value = ''); apply(); }
    else if (preset) {
      const days = ALL.map(row => row.day).filter(Boolean).sort(), max = days.at(-1);
      $('#f_dfrom').value = preset === 'all' ? '' : (date => (date.setDate(date.getDate() - (+preset - 1)), date.toISOString().slice(0,10)))(new Date(max + 'T00:00:00Z'));
      $('#f_dto').value = preset === 'all' ? '' : max; apply();
    }
  };
}
function apply() {
  const filters = Object.fromEntries(SEL.map(([key]) => [key, $('#f_' + key).value]));
  const player = $('#f_player').value.trim(), dateFrom = $('#f_dfrom').value, dateTo = $('#f_dto').value;
  const numeric = NUMF.map(([id,,key,isMin]) => [$('#f_' + id).value, key, isMin]).filter(item => item[0] !== '');
  ROWS = ALL.filter(row => SEL.every(([key]) => !filters[key] || String(row[key] ?? '') === filters[key]) &&
    (!player || String(row.player ?? '').includes(player)) && (!dateFrom || row.day >= dateFrom) &&
    (!dateTo || (row.day && row.day <= dateTo)) && numeric.every(([value,key,isMin]) => row[key] != null && (isMin ? row[key] >= +value : row[key] <= +value)));
  page = 0; $('#cnt').textContent = `${ROWS.length.toLocaleString()} of ${ALL.length.toLocaleString()} alerts match`; render();
}
function filterText() {
  const values = [];
  [['dfrom','Date from'],['dto','Date to'],['player','Player ID'],...SEL,...NUMF].forEach(([key,label]) => { const value = $('#f_' + key)?.value; if (value) values.push(label + ': ' + value); });
  return values.join('; ') || 'None';
}
