/* Galaxsys dashboard state, filtering, KPIs, charts and tables. */
const GX_STATE = {
  fileName: '', data: null, all: [], filtered: [], page: 0, pageSize: 100,
  charts: {}, sortKey: 'source_email_row', sortAsc: true, initialized: false
};

const GX_LABELS = {
  campaign_raw: 'Campaign', player_id: 'Player ID', partner_name: 'Partner',
  game_name: 'Game', game_type: 'Game Type', round_id: 'Round ID', cycle_id: 'Cycle ID',
  bet_count: 'Bet Count', win_streak_count: 'Win Streak', cancel_streak_count: 'Cancel Streak',
  bet_amount: 'Bet Amount', win_amount: 'Win Amount', avg_bet_amount: 'Avg Bet',
  negative_ggr: 'Negative GGR', multiplier: 'Multiplier', cashout_odd: 'Cashout Odd',
  round_crash_odd: 'Round Crash Odd', bet_date_utc: 'Bet Date (UTC)',
  first_bet_date_utc: 'First Bet Date (UTC)', last_bet_date_utc: 'Last Bet Date (UTC)',
  window_from_utc: 'From (UTC)', window_to_utc: 'To (UTC)',
  notification_time_utc: 'Notification Time (UTC)', schema_name: 'Schema',
  source_email_row: 'Source Email Row'
};

function gxDateFor(record) {
  return record.bet_date_utc || record.notification_time_utc ||
    record.first_bet_date_utc || record.last_bet_date_utc ||
    record.window_from_utc || record.window_to_utc || null;
}
function gxDateLabel(value) {
  if (!value) return '–';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) :
    `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 19)} UTC`;
}
function gxNum(values) {
  const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v));
  return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
}
function gxUnique(values) {
  return [...new Set(values.filter(v => v != null && String(v) !== ''))]
    .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
}
function gxCurrentFilters() {
  return {
    campaign: document.querySelector('#gxCampaign')?.value || '',
    partner: document.querySelector('#gxPartner')?.value || '',
    player: document.querySelector('#gxPlayer')?.value.trim().toLowerCase() || '',
    game: document.querySelector('#gxGame')?.value.trim().toLowerCase() || '',
    search: document.querySelector('#gxSearch')?.value.trim().toLowerCase() || '',
    from: document.querySelector('#gxDateFrom')?.value || '',
    to: document.querySelector('#gxDateTo')?.value || ''
  };
}
function gxBuildFilters() {
  const campaigns = gxUnique(GX_STATE.all.map(r => r.campaign_raw));
  const partners = gxUnique(GX_STATE.all.map(r => r.partner_name));
  const countByCampaign = GX_STATE.data?.campaign_counts || {};
  $('#gxCampaign').innerHTML = '<option value="">All campaigns</option>' + campaigns.map(c =>
    `<option value="${esc(c)}">${esc(c)} (${(countByCampaign[c] || 0).toLocaleString()})</option>`).join('');
  $('#gxPartner').innerHTML = '<option value="">All partners</option>' + partners.map(p =>
    `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  $('#gxPlayer').value = '';
  $('#gxGame').value = '';
  $('#gxSearch').value = '';
  $('#gxDateFrom').value = '';
  $('#gxDateTo').value = '';
  $('#gxCampaign').value = '';
  $('#gxPartner').value = '';
}
function gxApplyFilters() {
  const f = gxCurrentFilters();
  GX_STATE.filtered = GX_STATE.all.filter(r => {
    if (f.campaign && r.campaign_raw !== f.campaign) return false;
    if (f.partner && r.partner_name !== f.partner) return false;
    if (f.player && !String(r.player_id || '').toLowerCase().includes(f.player)) return false;
    if (f.game && !`${r.game_name || ''} ${r.game_type || ''}`.toLowerCase().includes(f.game)) return false;
    const date = gxDateFor(r);
    const day = date ? date.slice(0, 10) : '';
    if ((f.from || f.to) && !day) return false;
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (f.search) {
      const haystack = [r.campaign_raw, r.player_id, r.partner_name, r.game_name, r.game_type,
        r.round_id, r.cycle_id, r.bet_amount, r.win_amount, r.negative_ggr,
        ...Object.values(r.raw_fields || {})].join(' ').toLowerCase();
      if (!haystack.includes(f.search)) return false;
    }
    return true;
  });
  GX_STATE.page = 0;
  gxRenderDashboard();
}
function gxMetric(records, field) {
  const values = records.map(r => r[field]);
  return gxNum(values);
}
function gxKpis() {
  const rows = GX_STATE.filtered;
  const uniquePlayers = gxUnique(rows.map(r => r.player_id)).length;
  const uniquePartners = gxUnique(rows.map(r => r.partner_name)).length;
  const uniqueCampaigns = gxUnique(rows.map(r => r.campaign_raw)).length;
  const items = [
    ['Alert Records', rows.length], ['Campaign Types', uniqueCampaigns],
    ['Unique Players', uniquePlayers], ['Partners', uniquePartners],
    ['Bet Amount · alert rows', gxMetric(rows, 'bet_amount')],
    ['Win Amount · alert rows', gxMetric(rows, 'win_amount')],
    ['Negative GGR · alert rows', gxMetric(rows, 'negative_ggr')]
  ];
  $('#gxKpis').innerHTML = items.map(([label, value]) =>
    `<div class="kpi"><b>${typeof value === 'number' ? fmt(value) : '–'}</b><span>${label}</span></div>`).join('');
}
function gxGroup(records, key) {
  const map = new Map();
  for (const r of records) {
    const value = r[key] == null || r[key] === '' ? '(blank)' : String(r[key]);
    if (!map.has(value)) map.set(value, { key: value, count: 0, bet: 0, bet_n: 0, win: 0, win_n: 0, ggr: 0, ggr_n: 0, players: new Set() });
    const g = map.get(value);
    g.count++;
    if (r.player_id) g.players.add(r.player_id);
    for (const [field, sum, n] of [['bet_amount', 'bet', 'bet_n'], ['win_amount', 'win', 'win_n'], ['negative_ggr', 'ggr', 'ggr_n']]) {
      if (typeof r[field] === 'number') { g[sum] += r[field]; g[n]++; }
    }
  }
  return [...map.values()].map(g => ({
    ...g, players: g.players.size, share: records.length ? g.count / records.length * 100 : 0,
    bet: g.bet_n ? g.bet : null, win: g.win_n ? g.win : null, ggr: g.ggr_n ? g.ggr : null
  })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}
function gxDrawTable(el, columns, rows, limit = 100) {
  if (!el) return;
  const visible = columns.filter(([key], i) => i < 2 || rows.some(r => r[key] !== null && r[key] !== undefined && r[key] !== ''));
  el.innerHTML = `<table><thead><tr>${visible.map(([key, label]) =>
    `<th data-gx-sort="${key}">${label}${GX_STATE.sortKey === key ? (GX_STATE.sortAsc ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>` +
    rows.slice(0, limit).map(row => `<tr>${visible.map(([key]) => {
      const value = row[key];
      const numeric = typeof value === 'number';
      return `<td class="${numeric ? `num${value < 0 ? ' neg' : ''}` : ''}">${numeric ? fmt(value) : esc(value)}</td>`;
    }).join('')}</tr>`).join('') + '</tbody></table>' +
    (rows.length > limit ? `<p class="gx-hint">Showing ${limit.toLocaleString()} of ${rows.length.toLocaleString()}. Export Excel for the full breakdown.</p>` : '');
}
function gxCampaignSummary() {
  const rows = gxGroup(GX_STATE.filtered, 'campaign_raw').map(g => ({
    campaign: g.key, count: g.count, share: g.share, players: g.players, bet: g.bet, win: g.win, negative_ggr: g.ggr
  }));
  gxDrawTable($('#gxCampaignTable'), [
    ['campaign', 'Campaign'], ['count', 'Alerts'], ['share', 'Share %'], ['players', 'Unique Players'],
    ['bet', 'Bet Amount'], ['win', 'Win Amount'], ['negative_ggr', 'Negative GGR']
  ], rows);
}
function gxChart(id, type, labels, datasets, options = {}) {
  const canvas = document.getElementById(id);
  if (!canvas || !window.Chart) return;
  GX_STATE.charts[id]?.destroy();
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--acc').trim() || '#111111';
  const negative = css.getPropertyValue('--neg').trim() || '#d23f31';
  Chart.defaults.color = css.getPropertyValue('--mute').trim() || '#777777';
  Chart.defaults.borderColor = css.getPropertyValue('--line').trim() || '#e8e8ea';
  Chart.defaults.font.family = '"IBM Plex Sans", system-ui, sans-serif';
  GX_STATE.charts[id] = new Chart(canvas, {
    type,
    data: { labels, datasets: datasets.map(d => ({ backgroundColor: d.color || accent, borderColor: d.color || accent, borderWidth: 1, borderRadius: 4, ...d })) },
    options: { responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: datasets.length > 1 } }, ...options }
  });
  return { accent, negative };
}
function gxDrawCharts() {
  const campaign = gxGroup(GX_STATE.filtered, 'campaign_raw').slice(0, 18);
  gxChart('gxCampaignChart', 'bar', campaign.map(g => g.key), [{ label: 'Alert records', data: campaign.map(g => g.count) }], { indexAxis: 'y' });

  const dailyMap = new Map();
  for (const r of GX_STATE.filtered) {
    const date = gxDateFor(r);
    if (date) {
      const day = date.slice(0, 10);
      dailyMap.set(day, (dailyMap.get(day) || 0) + 1);
    }
  }
  const daily = [...dailyMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  gxChart('gxDailyChart', 'line', daily.map(x => x[0]), [{ label: 'Alert records', data: daily.map(x => x[1]), fill: false, tension: .18, pointRadius: 1 }]);

  const partners = gxGroup(GX_STATE.filtered, 'partner_name').slice(0, 10);
  gxChart('gxPartnerChart', 'bar', partners.map(g => g.key), [{ label: 'Alert records', data: partners.map(g => g.count) }], { indexAxis: 'y' });
}
function gxRecordColumns(rows) {
  const fields = [
    ['campaign_raw', 'Campaign'], ['player_id', 'Player ID'], ['partner_name', 'Partner'],
    ['game_name', 'Game'], ['game_type', 'Game Type'], ['bet_date_utc', 'Bet Date (UTC)'],
    ['bet_count', 'Bet Count'], ['win_streak_count', 'Win Streak'], ['cancel_streak_count', 'Cancel Streak'],
    ['bet_amount', 'Bet Amount'], ['win_amount', 'Win Amount'], ['avg_bet_amount', 'Avg Bet'],
    ['negative_ggr', 'Negative GGR'], ['multiplier', 'Multiplier'], ['cashout_odd', 'Cashout Odd'],
    ['round_crash_odd', 'Crash Odd'], ['round_id', 'Round ID'], ['cycle_id', 'Cycle ID'],
    ['first_bet_date_utc', 'First Bet (UTC)'], ['last_bet_date_utc', 'Last Bet (UTC)'],
    ['window_from_utc', 'From (UTC)'], ['window_to_utc', 'To (UTC)'],
    ['notification_time_utc', 'Notification Time (UTC)'], ['schema_name', 'Schema'], ['source_email_row', 'Source Row']
  ];
  return fields.filter(([key], i) => i < 3 || rows.some(r => r[key] !== null && r[key] !== undefined && r[key] !== ''));
}
function gxSortRows() {
  const rows = [...GX_STATE.filtered];
  const key = GX_STATE.sortKey;
  rows.sort((a, b) => {
    const x = a[key], y = b[key];
    let c;
    if (typeof x === 'number' || typeof y === 'number') c = (Number(x) || 0) - (Number(y) || 0);
    else c = String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true });
    return c * (GX_STATE.sortAsc ? 1 : -1);
  });
  return rows;
}
function gxDrawRecords() {
  const rows = gxSortRows();
  const pages = Math.max(1, Math.ceil(rows.length / GX_STATE.pageSize));
  GX_STATE.page = Math.max(0, Math.min(GX_STATE.page, pages - 1));
  const start = GX_STATE.page * GX_STATE.pageSize;
  const slice = rows.slice(start, start + GX_STATE.pageSize);
  const columns = gxRecordColumns(rows);
  $('#gxRecordsTable').innerHTML = `<table><thead><tr>${columns.map(([key, label]) =>
    `<th data-gx-sort="${key}">${label}${GX_STATE.sortKey === key ? (GX_STATE.sortAsc ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>` +
    slice.map(record => `<tr class="gx-record" data-source-row="${record.source_email_row}" data-record-index="${GX_STATE.all.indexOf(record)}">` +
      columns.map(([key]) => {
        let value = record[key];
        if (key.endsWith('_utc')) value = gxDateLabel(value);
        if (typeof value === 'number') return `<td class="num${value < 0 ? ' neg' : ''}">${fmt(value)}</td>`;
        return `<td>${esc(value)}</td>`;
      }).join('') + '</tr>').join('') + '</tbody></table>';
  $('#gxPageInfo').textContent = `Page ${GX_STATE.page + 1} of ${pages} · ${rows.length.toLocaleString()} records`;
  $('#gxPrev').disabled = GX_STATE.page <= 0;
  $('#gxNext').disabled = GX_STATE.page >= pages - 1;
}
function gxDrawQuality() {
  const q = GX_STATE.data.quality;
  const parts = [
    `Source rows: ${q.source_rows.toLocaleString()}`,
    `Emails with campaign block: ${q.emails_with_greeting.toLocaleString()}`,
    `Records parsed: ${q.parsed_records.toLocaleString()}`,
    `Emails without valid records: ${q.emails_without_records.toLocaleString()}`,
    `Malformed emails: ${q.malformed_emails.toLocaleString()}`,
    `Unknown schemas: ${q.unknown_schema_emails.toLocaleString()}`,
    `Unknown campaigns: ${q.unknown_campaign_emails.toLocaleString()}`
  ];
  const csvWarnings = window.CSV_IMPORT_WARNINGS || [];
  if (csvWarnings.length) parts.push(`CSV import note: ${csvWarnings.join(' ')}`);
  $('#gxQuality').textContent = parts.join(' · ');
  $('#gxFilterCount').textContent = `${GX_STATE.filtered.length.toLocaleString()} of ${GX_STATE.all.length.toLocaleString()} records match`;
}
function gxRenderDashboard() {
  if (!GX_STATE.data) return;
  gxDrawQuality(); gxKpis(); gxDrawCharts(); gxCampaignSummary(); gxDrawRecords();
  $('#gxDashboard').classList.remove('hide');
}
function gxClearData() {
  Object.values(GX_STATE.charts).forEach(chart => chart?.destroy());
  GX_STATE.charts = {};
  Object.assign(GX_STATE, { fileName: '', data: null, all: [], filtered: [], page: 0, sortKey: 'source_email_row', sortAsc: true });
  $('#gxDashboard').classList.add('hide');
  syncAppChrome();
}
function gxInitDashboard() {
  if (GX_STATE.initialized) return;
  GX_STATE.initialized = true;

  // Match the Relum preset row exactly: same .pre container, button order,
  // native button sizing, and result-count placement. Keep this change local
  // to the Galaxsys module; the shared app styles already define .pre.
  const filterHead = document.querySelector('#gxDashboard .gx-filter-head');
  if (filterHead) {
    filterHead.classList.remove('gx-filter-head');
    filterHead.innerHTML = `
      <button type="button" data-gx-preset="all">All data</button>
      <button type="button" data-gx-preset="30">Last 30 days</button>
      <button type="button" data-gx-preset="7">Last 7 days</button>
      <button type="button" id="gxClearFilters">Clear filters</button>
      <span id="gxFilterCount"></span>`;
  }

  const controls = ['#gxCampaign', '#gxPartner', '#gxPlayer', '#gxGame', '#gxSearch', '#gxDateFrom', '#gxDateTo'];
  controls.forEach(selector => {
    const el = $(selector);
    el.addEventListener('input', () => { clearTimeout(window._gxFilterTimer); window._gxFilterTimer = setTimeout(gxApplyFilters, 150); });
    el.addEventListener('change', gxApplyFilters);
  });

  // Date presets use the latest date in the imported Galaxsys data, matching
  // Relum's behavior even when the source export is historical.
  filterHead?.addEventListener('click', event => {
    const presetButton = event.target.closest('button[data-gx-preset]');
    if (!presetButton) return;
    const preset = presetButton.dataset.gxPreset;
    const latestDate = GX_STATE.all.map(gxDateFor).filter(Boolean)
      .map(value => value.slice(0, 10)).sort().at(-1) || '';

    if (preset === 'all' || !latestDate) {
      $('#gxDateFrom').value = '';
      $('#gxDateTo').value = '';
    } else {
      const days = Number(preset);
      const start = new Date(`${latestDate}T00:00:00.000Z`);
      start.setUTCDate(start.getUTCDate() - (days - 1));
      $('#gxDateFrom').value = start.toISOString().slice(0, 10);
      $('#gxDateTo').value = latestDate;
    }
    gxApplyFilters();
  });

  $('#gxClearFilters').onclick = () => {
    controls.forEach(selector => { $(selector).value = ''; });
    gxApplyFilters();
  };
  $('#gxPrev').onclick = () => { GX_STATE.page--; gxDrawRecords(); };
  $('#gxNext').onclick = () => { GX_STATE.page++; gxDrawRecords(); };
  $('#gxRecordsTable').addEventListener('click', event => {
    const th = event.target.closest('th[data-gx-sort]');
    if (th) {
      const key = th.dataset.gxSort;
      GX_STATE.sortAsc = GX_STATE.sortKey === key ? !GX_STATE.sortAsc : false;
      GX_STATE.sortKey = key; gxDrawRecords(); return;
    }
    const row = event.target.closest('tr.gx-record');
    if (!row) return;
    const following = row.nextElementSibling;
    if (following?.classList.contains('gx-detail-row')) { following.remove(); return; }
    const record = GX_STATE.all[Number(row.dataset.recordIndex)];
    const details = Object.entries(record.raw_fields || {}).map(([key, value]) =>
      `<div><b>${esc(key)}</b><span>${esc(value || '–')}</span></div>`).join('');
    const body = record.source_body ? `<details><summary>Original email body</summary><pre>${esc(record.source_body)}</pre></details>` : '';
    row.insertAdjacentHTML('afterend', `<tr class="gx-detail-row"><td colspan="${row.children.length}"><div class="gx-details">${details}</div>${body}</td></tr>`);
  });
}
