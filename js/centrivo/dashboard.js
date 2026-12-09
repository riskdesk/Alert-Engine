/* Centrivo dashboard: filters, KPI calculations, charts, summaries and drill-down. */
const CT_STATE = {
  initialized: false, fileName: '', data: null, all: [], filtered: [],
  charts: {}, page: 0, pageSize: 50, sortKey: 'source_row', sortAsc: false
};

function ctUnique(values) {
  return [...new Set(values.map(value => value == null ? '' : String(value).trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}
function ctPartyLabel(record) {
  if (record.partner_name) return record.partner_name;
  if (record.brand) return record.brand;
  if (record.partner_id) return `Partner ID ${record.partner_id}`;
  return '';
}
function ctRuleLabel(record) {
  return record.rule_name || record.condition || record.adjustment_type || '';
}
function ctDateLabel(value) {
  if (!value) return '–';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 19)} UTC`;
}
function ctNum(values) {
  const nums = values.filter(value => typeof value === 'number' && Number.isFinite(value));
  return nums.length ? nums.reduce((sum, value) => sum + value, 0) : null;
}
function ctAverage(values) {
  const nums = values.filter(value => typeof value === 'number' && Number.isFinite(value));
  return nums.length ? nums.reduce((sum, value) => sum + value, 0) / nums.length : null;
}
function ctSelectOptions(selector, firstLabel, values) {
  const el = document.querySelector(selector);
  if (!el) return;
  const current = el.value;
  el.innerHTML = `<option value="">${esc(firstLabel)}</option>` +
    ctUnique(values).map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
  if ([...el.options].some(option => option.value === current)) el.value = current;
}
function ctBuildFilters() {
  ctSelectOptions('#ctType', 'All alert types', CT_STATE.all.map(record => record.alert_type));
  ctSelectOptions('#ctParty', 'All partners and brands', CT_STATE.all.map(ctPartyLabel));
  ctSelectOptions('#ctProvider', 'All providers', CT_STATE.all.map(record => record.provider));
  ctSelectOptions('#ctCurrency', 'All currencies', CT_STATE.all.map(record => record.currency));
  ctSelectOptions('#ctRule', 'All rules and conditions', CT_STATE.all.map(ctRuleLabel));
  ['#ctPlayer', '#ctUsername', '#ctSearch', '#ctDateFrom', '#ctDateTo'].forEach(selector => {
    const el = document.querySelector(selector);
    if (el) el.value = '';
  });
  ['#ctType', '#ctParty', '#ctProvider', '#ctCurrency', '#ctRule'].forEach(selector => {
    const el = document.querySelector(selector);
    if (el) el.value = '';
  });
}
function ctCurrentFilters() {
  return {
    type: $('#ctType').value,
    party: $('#ctParty').value,
    provider: $('#ctProvider').value,
    player: $('#ctPlayer').value.trim().toLowerCase(),
    username: $('#ctUsername').value.trim().toLowerCase(),
    currency: $('#ctCurrency').value,
    rule: $('#ctRule').value,
    search: $('#ctSearch').value.trim().toLowerCase(),
    from: $('#ctDateFrom').value,
    to: $('#ctDateTo').value
  };
}
function ctSearchHaystack(record) {
  return [
    record.alert_type, record.source_subject, record.player_id, record.username,
    record.partner_name, record.partner_id, record.brand, record.provider, record.currency,
    record.ggr_amount, record.provider_ggr_amount, record.deposit_amount, record.adjustment_amount,
    record.adjustment_threshold, record.win_amount, record.condition, record.adjustment_type,
    record.balance_type, record.operation_type, record.calculation_mode, record.rule_name,
    record.round_id, record.event_date_utc, record.created_by, record.source_from_name,
    record.source_to_name, record.source_body, ...Object.values(record.source_fields || {})
  ].join(' ').toLowerCase();
}
function ctApplyFilters() {
  if (!CT_STATE.data) return;
  const filters = ctCurrentFilters();
  CT_STATE.filtered = CT_STATE.all.filter(record => {
    if (filters.type && record.alert_type !== filters.type) return false;
    if (filters.party && ctPartyLabel(record) !== filters.party) return false;
    if (filters.provider && record.provider !== filters.provider) return false;
    if (filters.player && !String(record.player_id || '').toLowerCase().includes(filters.player)) return false;
    if (filters.username && !String(record.username || '').toLowerCase().includes(filters.username)) return false;
    if (filters.currency && record.currency !== filters.currency) return false;
    if (filters.rule && ctRuleLabel(record) !== filters.rule) return false;
    const date = record.event_date_utc ? record.event_date_utc.slice(0, 10) : '';
    if ((filters.from || filters.to) && !date) return false;
    if (filters.from && date < filters.from) return false;
    if (filters.to && date > filters.to) return false;
    if (filters.search && !ctSearchHaystack(record).includes(filters.search)) return false;
    return true;
  });
  CT_STATE.page = 0;
  ctRenderDashboard();
}
function ctGroup(records, keyFn) {
  const groups = new Map();
  for (const record of records) {
    const key = String(keyFn(record) || '(not available)');
    if (!groups.has(key)) groups.set(key, { key, count: 0, players: new Set(), emails: new Set(), records: [] });
    const group = groups.get(key);
    group.count++;
    if (record.player_id) group.players.add(String(record.player_id));
    group.emails.add(record.source_row);
    group.records.push(record);
  }
  return [...groups.values()].map(group => ({
    key: group.key, count: group.count, players: group.players.size,
    emails: group.emails.size, records: group.records
  })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}
function ctKpis() {
  const rows = CT_STATE.filtered;
  const players = ctUnique(rows.map(record => record.player_id));
  const parties = ctUnique(rows.map(ctPartyLabel));
  const providers = ctUnique(rows.map(record => record.provider));
  const dated = rows.filter(record => record.event_date_utc).length;
  const emailRows = ctUnique(rows.map(record => record.source_row));
  const items = [
    ['Source emails', emailRows.length],
    ['Parsed alert records', rows.length],
    ['Identified players', players.length],
    ['Partners / brands', parties.length],
    ['Providers', providers.length],
    ['Records with event date', dated]
  ];
  $('#ctKpis').innerHTML = items.map(([label, value]) =>
    `<div class="kpi"><b>${Number(value).toLocaleString()}</b><span>${label}</span></div>`).join('');
}
function ctTypeSummary() {
  const groups = ctGroup(CT_STATE.filtered, record => record.alert_type);
  const rows = groups.map(group => ({
    type: group.key, source_emails: group.emails, records: group.count,
    players: group.players,
    parsed: group.records.filter(record => record.parse_status === 'parsed').length,
    partial: group.records.filter(record => record.parse_status !== 'parsed').length
  }));
  ctDrawTable($('#ctTypeTable'), [
    ['type', 'Alert type'], ['source_emails', 'Source emails'], ['records', 'Parsed event records'],
    ['players', 'Unique players'], ['parsed', 'Fully parsed'], ['partial', 'Partial / raw retained']
  ], rows);
}
function ctProviderSummary() {
  const relevant = CT_STATE.filtered.filter(record =>
    record.provider && (record.ggr_amount != null || record.provider_ggr_amount != null || record.win_amount != null));
  const groups = new Map();
  for (const record of relevant) {
    const value = record.ggr_amount ?? record.provider_ggr_amount ?? record.win_amount;
    const metric = record.ggr_amount != null ? 'Player GGR' :
      record.provider_ggr_amount != null ? 'Provider GGR' : 'Jackpot win';
    const key = [record.alert_type, record.provider, record.currency || '(currency not provided)', metric].join('\u0001');
    if (!groups.has(key)) groups.set(key, { type: record.alert_type, provider: record.provider,
      currency: record.currency || 'Not provided', metric, values: [], players: new Set(), count: 0 });
    const group = groups.get(key);
    group.count++;
    group.values.push(value);
    if (record.player_id) group.players.add(record.player_id);
  }
  const rows = [...groups.values()].map(group => ({
    type: group.type, provider: group.provider, currency: group.currency, metric: group.metric,
    alerts: group.count, players: group.players.size,
    average: ctAverage(group.values), minimum: Math.min(...group.values), maximum: Math.max(...group.values)
  })).sort((a, b) => b.alerts - a.alerts || a.provider.localeCompare(b.provider));
  ctDrawTable($('#ctProviderTable'), [
    ['type', 'Alert scope'], ['provider', 'Provider'], ['currency', 'Currency'], ['metric', 'Metric'],
    ['alerts', 'Alerts'], ['players', 'Players'], ['average', 'Average alert value'],
    ['minimum', 'Minimum'], ['maximum', 'Maximum']
  ], rows);
}
function ctPartySummary() {
  const groups = ctGroup(CT_STATE.filtered.filter(record => ctPartyLabel(record)), ctPartyLabel);
  const rows = groups.map(group => ({
    party: group.key, records: group.count, source_emails: group.emails, players: group.players,
    alert_types: ctUnique(group.records.map(record => record.alert_type)).length
  }));
  ctDrawTable($('#ctPartyTable'), [
    ['party', 'Partner / brand / partner ID'], ['records', 'Alert records'],
    ['source_emails', 'Source emails'], ['players', 'Identified players'], ['alert_types', 'Alert types']
  ], rows);
}
function ctMetricSummary() {
  const groups = new Map();
  for (const record of CT_STATE.filtered) {
    const value = record.ggr_amount ?? record.provider_ggr_amount ?? record.deposit_amount ??
      record.adjustment_amount ?? record.win_amount;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const metric = ctMetricName(record);
    const party = ctPartyLabel(record) || '(not provided)';
    const qualifier = record.rule_name || record.condition || record.adjustment_type || '';
    const currency = record.currency || 'Not provided';
    const key = [record.alert_type, metric, party, record.provider || '', qualifier, currency].join('\u0001');
    if (!groups.has(key)) groups.set(key, { type: record.alert_type, metric, party,
      provider: record.provider || '', qualifier, currency, values: [], thresholds: [], players: new Set() });
    const group = groups.get(key);
    group.values.push(value);
    if (typeof record.adjustment_threshold === 'number') group.thresholds.push(record.adjustment_threshold);
    if (record.player_id) group.players.add(record.player_id);
  }
  const rows = [...groups.values()].map(group => ({
    type: group.type, metric: group.metric, party: group.party, provider: group.provider,
    qualifier: group.qualifier, currency: group.currency, records: group.values.length,
    players: group.players.size, average: ctAverage(group.values),
    minimum: Math.min(...group.values), maximum: Math.max(...group.values),
    threshold: group.thresholds.length ? Math.max(...group.thresholds) : null
  })).sort((a, b) => b.records - a.records || a.type.localeCompare(b.type));
  ctDrawTable($('#ctMetricTable'), [
    ['type', 'Alert type'], ['metric', 'Metric'], ['party', 'Partner / brand / ID'],
    ['provider', 'Provider'], ['qualifier', 'Rule / condition / adjustment'],
    ['currency', 'Currency'], ['records', 'Records'], ['players', 'Players'],
    ['average', 'Average'], ['minimum', 'Minimum'], ['maximum', 'Maximum'],
    ['threshold', 'Max configured threshold']
  ], rows);
}
function ctDrawTable(el, columns, rows, limit = 100) {
  if (!el) return;
  const visible = columns.filter(([key], index) =>
    index < 2 || rows.some(row => row[key] !== null && row[key] !== undefined && row[key] !== ''));
  if (!rows.length) { el.innerHTML = '<p class="ct-hint" style="padding:10px">No records match the current filters.</p>'; return; }
  el.innerHTML = `<table><thead><tr>${visible.map(([key, label]) => `<th>${esc(label)}</th>`).join('')}</tr></thead><tbody>` +
    rows.slice(0, limit).map(row => `<tr>${visible.map(([key]) => {
      const value = row[key];
      const numeric = typeof value === 'number' && Number.isFinite(value);
      return `<td class="${numeric ? `num${value < 0 ? ' neg' : ''}` : ''}">${numeric ? fmt(value) : esc(value)}</td>`;
    }).join('')}</tr>`).join('') + '</tbody></table>' +
    (rows.length > limit ? `<p class="ct-hint">Showing ${limit.toLocaleString()} of ${rows.length.toLocaleString()} summary rows.</p>` : '');
}
function ctChart(id, type, labels, datasets, options = {}) {
  const canvas = document.getElementById(id);
  if (!canvas || !window.Chart) return;
  CT_STATE.charts[id]?.destroy();
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--acc').trim() || '#111111';
  Chart.defaults.color = css.getPropertyValue('--mute').trim() || '#777777';
  Chart.defaults.borderColor = css.getPropertyValue('--line').trim() || '#e8e8ea';
  Chart.defaults.font.family = '"IBM Plex Sans", system-ui, sans-serif';
  CT_STATE.charts[id] = new Chart(canvas, {
    type,
    data: { labels, datasets: datasets.map(dataset => ({
      backgroundColor: dataset.color || accent, borderColor: dataset.color || accent,
      borderWidth: 1, borderRadius: 4, ...dataset
    })) },
    options: { responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: datasets.length > 1 } }, ...options }
  });
}
function ctDrawCharts() {
  const byType = ctGroup(CT_STATE.filtered, record => record.alert_type);
  ctChart('ctTypeChart', 'bar', byType.map(group => group.key),
    [{ label: 'Alert records', data: byType.map(group => group.count) }], { indexAxis: 'y' });

  const providers = ctGroup(CT_STATE.filtered.filter(record => record.provider), record => record.provider).slice(0, 12);
  ctChart('ctProviderChart', 'bar', providers.map(group => group.key),
    [{ label: 'Provider-linked alert records', data: providers.map(group => group.count) }], { indexAxis: 'y' });

  const parties = ctGroup(CT_STATE.filtered.filter(record => ctPartyLabel(record)), ctPartyLabel).slice(0, 12);
  ctChart('ctPartyChart', 'bar', parties.map(group => group.key),
    [{ label: 'Alert records', data: parties.map(group => group.count) }], { indexAxis: 'y' });

  const dateMap = new Map();
  for (const record of CT_STATE.filtered) {
    if (!record.event_date_utc || record.alert_type !== 'Jackpot Win Notification') continue;
    const day = record.event_date_utc.slice(0, 10);
    dateMap.set(day, (dateMap.get(day) || 0) + 1);
  }
  const dates = [...dateMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  ctChart('ctDateChart', 'line', dates.map(item => item[0]), [
    { label: 'Jackpot notifications', data: dates.map(item => item[1]), fill: false, tension: .18, pointRadius: 3 }
  ]);
}
function ctRecordValue(record, key) {
  if (key === 'party_label') return ctPartyLabel(record);
  if (key === 'rule_label') return ctRuleLabel(record);
  return record[key];
}
function ctRecordColumns(rows) {
  const fields = [
    ['event_date_utc', 'Event date (UTC)'], ['alert_type', 'Alert type'],
    ['player_id', 'Player ID'], ['username', 'Username'], ['party_label', 'Partner / brand'],
    ['provider', 'Provider'], ['amount', 'Alert value'], ['currency', 'Currency'],
    ['rule_label', 'Rule / condition'], ['source_row', 'Source row']
  ];
  return fields.filter(([key], index) => index < 4 || rows.some(record => {
    const value = ctRecordValue(record, key);
    return value !== null && value !== undefined && value !== '';
  }));
}
function ctSortRows() {
  const rows = [...CT_STATE.filtered];
  const key = CT_STATE.sortKey;
  rows.sort((a, b) => {
    const x = ctRecordValue(a, key), y = ctRecordValue(b, key);
    let compare;
    if (typeof x === 'number' || typeof y === 'number') compare = (Number(x) || 0) - (Number(y) || 0);
    else compare = String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true, sensitivity: 'base' });
    return compare * (CT_STATE.sortAsc ? 1 : -1);
  });
  return rows;
}
function ctDrawRecords() {
  const rows = ctSortRows();
  const pages = Math.max(1, Math.ceil(rows.length / CT_STATE.pageSize));
  CT_STATE.page = Math.max(0, Math.min(CT_STATE.page, pages - 1));
  const start = CT_STATE.page * CT_STATE.pageSize;
  const slice = rows.slice(start, start + CT_STATE.pageSize);
  const columns = ctRecordColumns(rows);
  $('#ctRecordsTable').innerHTML = !rows.length
    ? '<p class="ct-hint" style="padding:10px">No records match the current filters.</p>'
    : `<table><thead><tr>${columns.map(([key, label]) => `<th data-ct-sort="${key}">${esc(label)}${CT_STATE.sortKey === key ? (CT_STATE.sortAsc ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>` +
      slice.map(record => `<tr class="ct-record" data-record-index="${CT_STATE.all.indexOf(record)}">` +
        columns.map(([key]) => {
          let value = ctRecordValue(record, key);
          if (key === 'event_date_utc') value = ctDateLabel(value);
          const numeric = typeof value === 'number' && Number.isFinite(value);
          return `<td class="${numeric ? `num${value < 0 ? ' neg' : ''}` : ''}">${numeric ? fmt(value) : esc(value)}</td>`;
        }).join('') + '</tr>').join('') + '</tbody></table>';
  $('#ctPageInfo').textContent = `Page ${CT_STATE.page + 1} of ${pages} · ${rows.length.toLocaleString()} records`;
  $('#ctPrev').disabled = CT_STATE.page <= 0;
  $('#ctNext').disabled = CT_STATE.page >= pages - 1;
}
function ctDrawQuality() {
  const q = CT_STATE.data.quality;
  const parts = [
    `Source rows: ${q.source_rows.toLocaleString()}`,
    `Source emails: ${q.source_emails.toLocaleString()}`,
    `Parsed event records: ${q.parsed_alert_records.toLocaleString()}`,
    `Partial records retained: ${q.partial_records.toLocaleString()}`,
    `Multi-player emails expanded: ${q.multi_player_emails.toLocaleString()}`,
    `Repeated Subject + Body groups retained: ${q.repeated_subject_body_groups.toLocaleString()}`,
    `Exact duplicate rows removed: ${q.duplicate_rows_removed.toLocaleString()}`
  ];
  const warnings = window.CSV_IMPORT_WARNINGS || [];
  if (warnings.length) parts.push(`CSV import note: ${warnings.join(' ')}`);
  $('#ctQuality').textContent = parts.join(' · ');
  $('#ctFilterCount').textContent = `${CT_STATE.filtered.length.toLocaleString()} of ${CT_STATE.all.length.toLocaleString()} records match`;
  const known = q.dated_records;
  const unknown = q.undated_records;
  $('#ctDateCoverage').textContent =
    `Date coverage: ${known.toLocaleString()} of ${q.parsed_alert_records.toLocaleString()} parsed alert records have an event timestamp; ${unknown.toLocaleString()} do not. Date presets and date ranges match dated records only. The CSV does not contain a general email sent/received timestamp.`;
}
function ctRenderDashboard() {
  if (!CT_STATE.data) return;
  ctDrawQuality();
  ctKpis();
  ctDrawCharts();
  ctTypeSummary();
  ctProviderSummary();
  ctMetricSummary();
  ctPartySummary();
  ctDrawRecords();
  $('#ctDashboard').classList.remove('hide');
}
function ctInitDashboard() {
  if (CT_STATE.initialized) return;
  CT_STATE.initialized = true;
  const controls = ['#ctType', '#ctParty', '#ctProvider', '#ctPlayer', '#ctUsername', '#ctCurrency', '#ctRule', '#ctSearch', '#ctDateFrom', '#ctDateTo'];
  controls.forEach(selector => {
    const el = $(selector);
    el.addEventListener('input', () => {
      clearTimeout(window._ctFilterTimer);
      window._ctFilterTimer = setTimeout(ctApplyFilters, 150);
    });
    el.addEventListener('change', ctApplyFilters);
  });
  $('#ctPresets').addEventListener('click', event => {
    const button = event.target.closest('button[data-ct-preset]');
    if (!button) return;
    const preset = button.dataset.ctPreset;
    const latestDate = CT_STATE.all.map(record => record.event_date_utc).filter(Boolean)
      .map(value => value.slice(0, 10)).sort().at(-1) || '';
    if (preset === 'all') {
      $('#ctDateFrom').value = '';
      $('#ctDateTo').value = '';
    } else if (!latestDate) {
      notify('Date filter unavailable', 'No event timestamps are available in this Centrivo file.', 0);
      return;
    } else {
      const start = new Date(`${latestDate}T00:00:00.000Z`);
      start.setUTCDate(start.getUTCDate() - (Number(preset) - 1));
      $('#ctDateFrom').value = start.toISOString().slice(0, 10);
      $('#ctDateTo').value = latestDate;
    }
    ctApplyFilters();
  });
  $('#ctClearFilters').onclick = () => {
    ctBuildFilters();
    ctApplyFilters();
  };
  $('#ctPrev').onclick = () => { CT_STATE.page--; ctDrawRecords(); };
  $('#ctNext').onclick = () => { CT_STATE.page++; ctDrawRecords(); };
  $('#ctRecordsTable').addEventListener('click', event => {
    const header = event.target.closest('th[data-ct-sort]');
    if (header) {
      const key = header.dataset.ctSort;
      CT_STATE.sortAsc = CT_STATE.sortKey === key ? !CT_STATE.sortAsc : false;
      CT_STATE.sortKey = key;
      ctDrawRecords();
      return;
    }
    const row = event.target.closest('tr.ct-record');
    if (!row) return;
    const following = row.nextElementSibling;
    if (following?.classList.contains('ct-detail-row')) { following.remove(); return; }
    const record = CT_STATE.all[Number(row.dataset.recordIndex)];
    if (!record) return;
    const keys = Object.keys(record).filter(key => !['source_body', 'source_fields'].includes(key));
    const details = keys.map(key => {
      const label = CentrivoParser.LABELS[key] || key.replace(/_/g, ' ');
      let value = record[key];
      if (typeof value === 'number') value = fmt(value);
      return `<div><b>${esc(label)}</b><span>${esc(value == null || value === '' ? '–' : value)}</span></div>`;
    }).join('');
    const raw = `<details><summary>Original Body</summary><pre>${esc(record.source_body || '')}</pre></details>`;
    const source = `<details><summary>Original source columns</summary><pre>${esc(JSON.stringify(record.source_fields || {}, null, 2))}</pre></details>`;
    row.insertAdjacentHTML('afterend',
      `<tr class="ct-detail-row"><td colspan="${row.children.length}"><div class="ct-details">${details}</div>${raw}${source}</td></tr>`);
  });
}
function ctClearData() {
  Object.values(CT_STATE.charts).forEach(chart => chart?.destroy());
  CT_STATE.charts = {};
  Object.assign(CT_STATE, { fileName: '', data: null, all: [], filtered: [], page: 0,
    sortKey: 'source_row', sortAsc: false });
  $('#file').value = '';
  $('#ctDashboard').classList.add('hide');
  syncAppChrome();
}
function initCentrivo() {
  ctInitDashboard();
}
