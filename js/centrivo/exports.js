/* Centrivo Excel and PDF exports; uses the same XLSX/jsPDF libraries as Galaxsys. */
function ctFilterSummary() {
  const f = ctCurrentFilters();
  const labels = [
    ['type', 'Alert type'], ['party', 'Partner / brand'], ['provider', 'Provider'],
    ['player', 'Player ID contains'], ['username', 'Username contains'], ['currency', 'Currency'],
    ['rule', 'Rule / condition'], ['search', 'Search'], ['from', 'Event date from'], ['to', 'Event date to']
  ];
  return labels.filter(([key]) => f[key]).map(([key, label]) => `${label}: ${f[key]}`).join('; ') || 'None';
}
function ctWorkbookSheet(wb, name, rows, widths = null) {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = widths || (rows[0] || []).map(() => ({ wch: 20 }));
  if (sheet['!ref']) sheet['!autofilter'] = { ref: sheet['!ref'] };
  XLSX.utils.book_append_sheet(wb, sheet, name);
  return sheet;
}
function ctMetricName(record) {
  if (record.ggr_amount != null) return 'Player GGR';
  if (record.provider_ggr_amount != null) return 'Provider total GGR';
  if (record.deposit_amount != null) return 'Daily deposit amount';
  if (record.adjustment_amount != null) return 'Balance adjustment';
  if (record.win_amount != null) return 'Jackpot win';
  return 'Not available';
}
function ctMetricValue(record) {
  return record.ggr_amount ?? record.provider_ggr_amount ?? record.deposit_amount ??
    record.adjustment_amount ?? record.win_amount ?? '';
}
function ctExportRows(records) {
  return records.map(record => ({
    'Source Email Row': record.source_row,
    'Alert Type': record.alert_type,
    'Player ID': record.player_id,
    'Username': record.username,
    'Partner': record.partner_name,
    'Partner ID': record.partner_id,
    'Brand': record.brand,
    'Provider': record.provider,
    'Metric': ctMetricName(record),
    'Alert Value': ctMetricValue(record),
    'Currency': record.currency,
    'Condition': record.condition,
    'Adjustment Type': record.adjustment_type,
    'Balance Type': record.balance_type,
    'Operation Type': record.operation_type,
    'Calculation Mode': record.calculation_mode,
    'Rule': record.rule_name,
    'Configured Threshold': record.adjustment_threshold ?? '',
    'Round ID': record.round_id,
    'Event Date (UTC)': record.event_date_utc || '',
    'Parse Status': record.parse_status,
    'Original Subject': record.source_subject,
    'Original Body': record.source_body
  }));
}
function ctMetricSummaryRows(records) {
  const groups = new Map();
  for (const record of records) {
    const value = ctMetricValue(record);
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const party = ctPartyLabel(record) || '(not provided)';
    const qualifier = record.rule_name || record.condition || record.adjustment_type || '';
    const currency = record.currency || 'Not provided';
    const key = [record.alert_type, ctMetricName(record), party, record.provider || '', qualifier, currency].join('\u0001');
    if (!groups.has(key)) groups.set(key, {
      type: record.alert_type, metric: ctMetricName(record), party, provider: record.provider || '',
      qualifier, currency, values: [], thresholds: [], players: new Set()
    });
    const group = groups.get(key);
    group.values.push(value);
    if (typeof record.adjustment_threshold === 'number') group.thresholds.push(record.adjustment_threshold);
    if (record.player_id) group.players.add(record.player_id);
  }
  return [...groups.values()].map(group => ({
    type: group.type, metric: group.metric, party: group.party, provider: group.provider,
    qualifier: group.qualifier, currency: group.currency, records: group.values.length,
    players: group.players.size, average: ctAverage(group.values),
    minimum: Math.min(...group.values), maximum: Math.max(...group.values),
    threshold: group.thresholds.length ? Math.max(...group.thresholds) : ''
  })).sort((a, b) => b.records - a.records || a.type.localeCompare(b.type));
}
function ctExportExcel() {
  try {
    const wb = XLSX.utils.book_new();
    const records = CT_STATE.filtered;
    const q = CT_STATE.data.quality;
    const uniquePlayers = ctUnique(records.map(record => record.player_id)).length;
    const sourceEmails = ctUnique(records.map(record => record.source_row)).length;
    const summary = [
      ['Centrivo Risk Alert Report'],
      ['Source file', CT_STATE.fileName],
      ['Generated', new Date().toLocaleString()],
      ['Applied filters', ctFilterSummary()],
      [], ['Metric', 'Value'],
      ['Filtered parsed alert records', records.length],
      ['Unique source emails represented', sourceEmails],
      ['Identified players', uniquePlayers],
      ['Records with event date', records.filter(record => record.event_date_utc).length],
      ['Records without event date', records.filter(record => !record.event_date_utc).length],
      ['Total source email rows', q.source_rows],
      ['Source emails parsed', q.source_emails],
      ['Parsed alert records in source', q.parsed_alert_records],
      ['Partial records retained', q.partial_records],
      ['Multi-player emails expanded', q.multi_player_emails],
      ['Repeated Subject + Body groups retained', q.repeated_subject_body_groups],
      ['Exact duplicate rows removed', q.duplicate_rows_removed],
      ['Date coverage note', 'Only Jackpot Win Notification records contain event timestamps in this export.']
    ];
    ctWorkbookSheet(wb, 'Summary & KPIs', summary, [{ wch: 42 }, { wch: 90 }]);

    const typeGroups = ctGroup(records, record => record.alert_type);
    ctWorkbookSheet(wb, 'Alert Type Summary', [
      ['Alert Type', 'Source Emails', 'Event Records', 'Unique Players', 'Fully Parsed', 'Partial / Raw Retained'],
      ...typeGroups.map(group => [
        group.key, group.emails, group.count, group.players,
        group.records.filter(record => record.parse_status === 'parsed').length,
        group.records.filter(record => record.parse_status !== 'parsed').length
      ])
    ], [{ wch: 42 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 22 }]);

    const providerRows = [];
    for (const record of records) {
      const value = ctMetricValue(record);
      if (!record.provider || typeof value !== 'number') continue;
      providerRows.push(record);
    }
    const providerGroups = new Map();
    for (const record of providerRows) {
      const key = [record.alert_type, record.provider, record.currency || 'Not provided', ctMetricName(record)].join('\u0001');
      if (!providerGroups.has(key)) providerGroups.set(key, { type: record.alert_type, provider: record.provider,
        currency: record.currency || 'Not provided', metric: ctMetricName(record), values: [], players: new Set(), count: 0 });
      const group = providerGroups.get(key);
      group.values.push(ctMetricValue(record)); group.count++;
      if (record.player_id) group.players.add(record.player_id);
    }
    ctWorkbookSheet(wb, 'Provider Summary', [
      ['Alert Type', 'Provider', 'Currency', 'Metric', 'Alerts', 'Unique Players', 'Average', 'Minimum', 'Maximum'],
      ...[...providerGroups.values()].sort((a, b) => b.count - a.count).map(group => [
        group.type, group.provider, group.currency, group.metric, group.count, group.players.size,
        ctAverage(group.values), Math.min(...group.values), Math.max(...group.values)
      ])
    ], [{ wch: 35 }, { wch: 28 }, { wch: 14 }, { wch: 24 }, { wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }]);

    const metricRows = ctMetricSummaryRows(records);
    ctWorkbookSheet(wb, 'Alert Value Summary', [
      ['Alert Type', 'Metric', 'Partner / Brand / ID', 'Provider', 'Rule / Condition / Adjustment', 'Currency',
        'Alert Records', 'Unique Players', 'Average', 'Minimum', 'Maximum', 'Max Configured Threshold'],
      ...metricRows.map(row => [row.type, row.metric, row.party, row.provider, row.qualifier,
        row.currency, row.records, row.players, row.average, row.minimum, row.maximum, row.threshold])
    ], [{ wch: 35 }, { wch: 25 }, { wch: 36 }, { wch: 25 }, { wch: 38 }, { wch: 15 },
      { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 24 }]);

    const partyGroups = ctGroup(records.filter(record => ctPartyLabel(record)), ctPartyLabel);
    ctWorkbookSheet(wb, 'Partner Brand Summary', [
      ['Partner / Brand / Partner ID', 'Alert Records', 'Source Emails', 'Unique Players', 'Alert Types'],
      ...partyGroups.map(group => [group.key, group.count, group.emails, group.players,
        ctUnique(group.records.map(record => record.alert_type)).join(' | ')])
    ], [{ wch: 42 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 60 }]);

    const exported = ctExportRows(records);
    const headers = exported.length ? Object.keys(exported[0]) : ['Source Email Row', 'Alert Type'];
    ctWorkbookSheet(wb, 'Filtered Alert Records', [
      headers, ...exported.map(row => headers.map(header => row[header] ?? ''))
    ], headers.map(header => ({ wch: Math.min(48, Math.max(14, header.length + 2)) })));

    // Keep one original row per source email, including the untouched Body and
    // all Outlook metadata columns. Multi-player deposit events link back here.
    const seen = new Set();
    const rawRecords = [];
    for (const record of records) {
      if (seen.has(record.source_row)) continue;
      seen.add(record.source_row);
      rawRecords.push(record);
    }
    const rawHeaders = ['Source Email Row', ...CT_STATE.data.headers];
    ctWorkbookSheet(wb, 'Raw Source Emails', [
      rawHeaders,
      ...rawRecords.map(record => [record.source_row,
        ...CT_STATE.data.headers.map(header => record.source_fields?.[header] ?? '')])
    ], rawHeaders.map(header => ({ wch: Math.min(55, Math.max(14, String(header).length + 2)) })));

    ctWorkbookSheet(wb, 'Data Quality', [
      ['Data Quality Metric', 'Value'],
      ...Object.entries(q).filter(([, value]) => typeof value === 'number').map(([key, value]) => [key, value]),
      ['Alert Types', CT_STATE.data.alert_types.join(' | ')],
      ['Date Coverage', 'Event date is populated only for jackpot alerts; other records remain undated.']
    ], [{ wch: 42 }, { wch: 90 }]);

    const name = 'centrivo-risk-alert-report.xlsx';
    XLSX.writeFile(wb, name);
    done(); status('Centrivo Excel exported'); notify('Excel exported', name, 1);
  } catch (error) {
    showError('Centrivo Excel export failed', error);
  }
}
function ctPdfText(value) {
  return String(value == null ? '' : value).replace(/[^\x20-\x7E]/g, ' ');
}
function ctPdfFooter(doc) {
  const pages = doc.internal.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(7); doc.setTextColor(115, 115, 120);
    doc.text(`Centrivo Risk Alert Report · ${page} / ${pages}`, 40, doc.internal.pageSize.getHeight() - 18);
  }
}
function ctExportPdf() {
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const records = CT_STATE.filtered;
    const sourceEmails = ctUnique(records.map(record => record.source_row)).length;
    const kpis = [
      ['Filtered alert records', records.length],
      ['Source emails represented', sourceEmails],
      ['Identified players', ctUnique(records.map(record => record.player_id)).length],
      ['Partners / brands', ctUnique(records.map(ctPartyLabel)).length],
      ['Providers', ctUnique(records.map(record => record.provider)).length],
      ['Records with event date', records.filter(record => record.event_date_utc).length]
    ];
    doc.autoTableSetDefaults({
      headStyles: { fillColor: [17, 17, 17], textColor: 255 },
      alternateRowStyles: { fillColor: [246, 246, 247] },
      styles: { lineColor: [232, 232, 234], textColor: [35, 35, 38], overflow: 'linebreak' }
    });
    doc.setFontSize(17); doc.setTextColor(15, 15, 18);
    doc.text('Centrivo Risk Alert Report', 40, 38);
    doc.setFontSize(8); doc.setTextColor(100, 100, 105);
    doc.text(ctPdfText(`Generated ${new Date().toLocaleString()} | Source: ${CT_STATE.fileName}`), 40, 54);
    const filterLines = doc.splitTextToSize(ctPdfText(`Filters: ${ctFilterSummary()}`), 750);
    doc.text(filterLines, 40, 68);
    doc.setFontSize(7);
    doc.text('Date coverage: event timestamps are available only for Jackpot Win Notification records; undated records are not assigned an inferred date.',
      40, 68 + filterLines.length * 10);
    const startY = 84 + filterLines.length * 10;
    doc.autoTable({ startY, head: [['Metric', 'Value']],
      body: kpis.map(([label, value]) => [label, fmt(value)]),
      styles: { fontSize: 8, cellPadding: 4 }, tableWidth: 290, margin: { left: 40 } });

    const typeGroups = ctGroup(records, record => record.alert_type);
    let y = doc.lastAutoTable.finalY + 18;
    if (y > 430) { doc.addPage(); y = 40; }
    doc.setFontSize(11); doc.setTextColor(20, 20, 22);
    doc.text('Alert Type Summary', 40, y);
    doc.autoTable({ startY: y + 6,
      head: [['Alert Type', 'Source Emails', 'Event Records', 'Players']],
      body: typeGroups.map(group => [ctPdfText(group.key), group.emails, group.count, group.players]),
      styles: { fontSize: 7, cellPadding: 3 }, margin: { left: 40, right: 40 }
    });

    const providerGroups = ctGroup(records.filter(record => record.provider), record => record.provider).slice(0, 20);
    y = doc.lastAutoTable.finalY + 18;
    if (y > 430) { doc.addPage(); y = 40; }
    doc.setFontSize(11); doc.text('Top Providers', 40, y);
    doc.autoTable({ startY: y + 6, head: [['Provider', 'Alert Records']],
      body: providerGroups.map(group => [ctPdfText(group.key), group.count]),
      styles: { fontSize: 7, cellPadding: 3 }, tableWidth: 360, margin: { left: 40 }
    });

    const valueGroups = ctMetricSummaryRows(records);
    y = doc.lastAutoTable.finalY + 18;
    if (y > 425) { doc.addPage(); y = 40; }
    doc.setFontSize(11); doc.text('Alert Value Summary', 40, y);
    doc.autoTable({ startY: y + 6,
      head: [['Alert Type', 'Metric', 'Party', 'Provider', 'Currency', 'Records', 'Average', 'Min', 'Max']],
      body: valueGroups.map(row => [
        ctPdfText(row.type), ctPdfText(row.metric), ctPdfText(row.party), ctPdfText(row.provider),
        ctPdfText(row.currency), row.records, row.average == null ? '–' : fmt(row.average),
        fmt(row.minimum), fmt(row.maximum)
      ]),
      styles: { fontSize: 6.4, cellPadding: 2.5 }, margin: { left: 30, right: 30 },
      columnStyles: { 0: { cellWidth: 100 }, 1: { cellWidth: 90 }, 2: { cellWidth: 95 },
        3: { cellWidth: 80 }, 4: { cellWidth: 55 }, 5: { cellWidth: 45 },
        6: { cellWidth: 70 }, 7: { cellWidth: 60 }, 8: { cellWidth: 60 } }
    });

    for (const [id, title] of [
      ['ctTypeChart', 'Alerts by Type'], ['ctProviderChart', 'Provider Alerts'], ['ctPartyChart', 'Top Partners and Brands']
    ]) {
      const chart = CT_STATE.charts[id];
      if (!chart?.toBase64Image) continue;
      try {
        doc.addPage(); doc.setFontSize(12); doc.text(title, 40, 40);
        doc.addImage(chart.toBase64Image(), 'PNG', 40, 55, 740, 400);
      } catch (error) { console.warn(`Skipping ${title} chart in Centrivo PDF`, error); }
    }

    doc.addPage(); doc.setFontSize(12); doc.text('Filtered Alert Records', 40, 40);
    const detailRows = records.map(record => [
      ctPdfText(record.alert_type), ctPdfText(record.player_id), ctPdfText(ctPartyLabel(record)),
      ctPdfText(record.provider), ctPdfText(ctMetricName(record)),
      ctPdfText(record.amount == null ? '' : `${fmt(record.amount)} ${record.currency || ''}`),
      ctPdfText(ctDateLabel(record.event_date_utc)), String(record.source_row ?? '')
    ]);
    doc.autoTable({
      startY: 48,
      head: [['Alert Type', 'Player ID', 'Partner / Brand', 'Provider', 'Metric', 'Value', 'Event Date (UTC)', 'Source Row']],
      body: detailRows,
      styles: { fontSize: 6.3, cellPadding: 3, overflow: 'linebreak', valign: 'top' },
      headStyles: { fillColor: [17, 17, 17], textColor: 255 },
      alternateRowStyles: { fillColor: [246, 246, 247] },
      columnStyles: {
        0: { cellWidth: 112 }, 1: { cellWidth: 72 }, 2: { cellWidth: 92 },
        3: { cellWidth: 78 }, 4: { cellWidth: 82 }, 5: { cellWidth: 65 },
        6: { cellWidth: 100 }, 7: { cellWidth: 45 }
      },
      margin: { left: 30, right: 30, top: 48, bottom: 30 },
      showHead: 'everyPage', pageBreak: 'auto'
    });
    ctPdfFooter(doc);
    const name = 'centrivo-risk-alert-report.pdf';
    doc.save(name);
    done(); status('Centrivo PDF exported'); notify('PDF exported', name, 1);
  } catch (error) {
    showError('Centrivo PDF export failed', error);
  }
}
