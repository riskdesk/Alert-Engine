/* Galaxsys Excel and PDF exports. Report styling follows the Relum exports. */
function gxExportRows(records) {
  const fields = GalaxsysParser.CANONICAL_FIELDS;
  return records.map(record => ({
    'Source Email Row': record.source_email_row ?? '',
    'Campaign': record.campaign_raw,
    'Campaign Normalized': record.campaign_normalized,
    'Provider': record.provider,
    'Schema': record.schema_name,
    ...Object.fromEntries(fields.map(field => [GX_LABELS[field] || field, record[field] ?? '']))
  }));
}
function gxWorkbookSheet(wb, name, rows, widths = null) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = widths || (rows[0] || []).map(() => ({ wch: 19 }));
  if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
  XLSX.utils.book_append_sheet(wb, ws, name);
  return ws;
}
function gxExportExcel() {
  try {
    const wb = XLSX.utils.book_new();
    const rows = GX_STATE.filtered;
    const q = GX_STATE.data.quality;
    const summary = [
      ['Galaxsys Risk Alert Report'],
      ['Source file', GX_STATE.fileName],
      ['Generated', new Date().toLocaleString()],
      ['Filters', gxFilterSummary()],
      [], ['Metric', 'Value'],
      ['Filtered alert records', rows.length],
      ['Total source rows', q.source_rows],
      ['Emails with campaign block', q.emails_with_greeting],
      ['Emails without valid records', q.emails_without_records],
      ['Malformed emails', q.malformed_emails],
      ['Unknown schemas', q.unknown_schema_emails],
      ['Unknown campaigns', q.unknown_campaign_emails],
      ['Unique players', gxUnique(rows.map(r => r.player_id)).length],
      ['Unique partners', gxUnique(rows.map(r => r.partner_name)).length],
      ['Bet Amount (alert rows)', gxMetric(rows, 'bet_amount') ?? ''],
      ['Win Amount (alert rows)', gxMetric(rows, 'win_amount') ?? ''],
      ['Negative GGR (alert rows)', gxMetric(rows, 'negative_ggr') ?? '']
    ];
    gxWorkbookSheet(wb, 'Summary & KPIs', summary, [{ wch: 34 }, { wch: 65 }]);

    const campaignGroups = gxGroup(rows, 'campaign_raw');
    gxWorkbookSheet(wb, 'Campaign Summary', [
      ['Campaign', 'Alert Records', 'Share %', 'Unique Players', 'Bet Amount', 'Win Amount', 'Negative GGR'],
      ...campaignGroups.map(g => [g.key, g.count, Number(g.share.toFixed(2)), g.players, g.bet ?? '', g.win ?? '', g.ggr ?? ''])
    ], [{ wch: 42 }, { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }]);

    const partnerGroups = gxGroup(rows.filter(r => r.partner_name), 'partner_name');
    gxWorkbookSheet(wb, 'Partner Summary', [
      ['Partner', 'Alert Records', 'Unique Players', 'Bet Amount', 'Win Amount', 'Negative GGR'],
      ...partnerGroups.map(g => [g.key, g.count, g.players, g.bet ?? '', g.win ?? '', g.ggr ?? ''])
    ], [{ wch: 38 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }]);

    const gameGroups = gxGroup(rows.filter(r => r.game_name || r.game_type).map(r => ({ ...r, game_label: r.game_name || r.game_type })), 'game_label');
    gxWorkbookSheet(wb, 'Game Summary', [
      ['Game', 'Alert Records', 'Unique Players', 'Bet Amount', 'Win Amount', 'Negative GGR'],
      ...gameGroups.map(g => [g.key, g.count, g.players, g.bet ?? '', g.win ?? '', g.ggr ?? ''])
    ], [{ wch: 32 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }]);

    const exported = gxExportRows(rows);
    const headers = exported.length ? Object.keys(exported[0]) : ['Source Email Row', 'Campaign'];
    gxWorkbookSheet(wb, 'Filtered Alerts', [headers, ...exported.map(row => headers.map(header => row[header] ?? ''))],
      headers.map(header => ({ wch: Math.min(34, Math.max(14, header.length + 2)) })));

    const qRows = [
      ['Data Quality Metric', 'Count'],
      ...Object.entries(q).filter(([, value]) => typeof value === 'number').map(([key, value]) => [key, value]),
      ['Unrecognized Campaigns', (q.unrecognized_campaigns || []).join(' | ')]
    ];
    gxWorkbookSheet(wb, 'Data Quality', qRows, [{ wch: 38 }, { wch: 80 }]);

    const name = 'galaxsys-risk-alert-report.xlsx';
    XLSX.writeFile(wb, name);
    done(); status('Galaxsys Excel exported'); notify('Excel exported', name, 1);
  } catch (error) {
    showError('Galaxsys Excel export failed', error);
  }
}
function gxFilterSummary() {
  const f = gxCurrentFilters();
  const labels = [['campaign', 'Campaign'], ['partner', 'Partner'], ['player', 'Player ID'], ['game', 'Game'],
    ['search', 'Search'], ['from', 'Date from'], ['to', 'Date to']];
  return labels.filter(([key]) => f[key]).map(([key, label]) => `${label}: ${f[key]}`).join('; ') || 'None';
}
function gxPdfText(value) {
  return String(value == null ? '' : value).replace(/[^\x20-\x7E]/g, ' ');
}
function gxRecordDetail(record) {
  const items = [
    ['Bet Count', record.bet_count], ['Bet', record.bet_amount], ['Win', record.win_amount],
    ['Avg Bet', record.avg_bet_amount], ['Negative GGR', record.negative_ggr],
    ['Multiplier', record.multiplier], ['Win Streak', record.win_streak_count],
    ['Cancel Streak', record.cancel_streak_count], ['Cashout Odd', record.cashout_odd],
    ['Crash Odd', record.round_crash_odd], ['Round ID', record.round_id], ['Cycle ID', record.cycle_id],
    ['Bet Date', record.bet_date_utc], ['Notification', record.notification_time_utc],
    ['First Bet', record.first_bet_date_utc], ['Last Bet', record.last_bet_date_utc],
    ['Window', record.window_from_utc && record.window_to_utc ? `${record.window_from_utc} - ${record.window_to_utc}` : null]
  ].filter(([, value]) => value !== null && value !== undefined && value !== '');
  return items.map(([label, value]) => `${label}: ${value}`).join(' | ') || 'No additional numeric or date fields';
}
function gxPdfFooter(doc) {
  const pages = doc.internal.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page); doc.setFontSize(7); doc.setTextColor(115, 115, 120);
    doc.text(`Galaxsys Risk Alert Report · ${page} / ${pages}`, 40, doc.internal.pageSize.getHeight() - 18);
  }
}
function gxExportPdf() {
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const records = GX_STATE.filtered;
    const kpis = [
      ['Filtered alert records', records.length],
      ['Campaigns', gxUnique(records.map(r => r.campaign_raw)).length],
      ['Unique players', gxUnique(records.map(r => r.player_id)).length],
      ['Unique partners', gxUnique(records.map(r => r.partner_name)).length],
      ['Bet Amount · alert rows', gxMetric(records, 'bet_amount')],
      ['Win Amount · alert rows', gxMetric(records, 'win_amount')],
      ['Negative GGR · alert rows', gxMetric(records, 'negative_ggr')]
    ];
    doc.autoTableSetDefaults({
      headStyles: { fillColor: [17, 17, 17], textColor: 255 },
      alternateRowStyles: { fillColor: [246, 246, 247] },
      styles: { lineColor: [232, 232, 234], textColor: [35, 35, 38], overflow: 'linebreak' }
    });
    doc.setFontSize(17); doc.setTextColor(15, 15, 18); doc.text('Galaxsys Risk Alert Report', 40, 38);
    doc.setFontSize(8); doc.setTextColor(100, 100, 105);
    doc.text(gxPdfText(`Generated ${new Date().toLocaleString()} | Source: ${GX_STATE.fileName}`), 40, 54);
    const filterLines = doc.splitTextToSize(gxPdfText(`Filters: ${gxFilterSummary()}`), 750);
    doc.text(filterLines, 40, 68);
    doc.autoTable({ startY: 80 + filterLines.length * 10, head: [['Metric', 'Value']],
      body: kpis.map(([label, value]) => [label, value == null ? '–' : fmt(value)]),
      styles: { fontSize: 8, cellPadding: 4 }, tableWidth: 290, margin: { left: 40 } });

    const campaignGroups = gxGroup(records, 'campaign_raw');
    let y = doc.lastAutoTable.finalY + 18;
    if (y > 430) { doc.addPage(); y = 40; }
    doc.setFontSize(11); doc.setTextColor(20, 20, 22); doc.text('Campaign Summary', 40, y);
    doc.autoTable({ startY: y + 6,
      head: [['Campaign', 'Alerts', 'Share %', 'Players', 'Bet Amount', 'Win Amount', 'Negative GGR']],
      body: campaignGroups.map(g => [gxPdfText(g.key), g.count, `${g.share.toFixed(1)}%`, g.players,
        g.bet == null ? '–' : fmt(g.bet), g.win == null ? '–' : fmt(g.win), g.ggr == null ? '–' : fmt(g.ggr)]),
      styles: { fontSize: 7, cellPadding: 3 }, margin: { left: 40, right: 40 } });

    for (const [id, title] of [['gxCampaignChart', 'Alerts by Campaign'], ['gxDailyChart', 'Alerts Over Time']]) {
      const canvas = document.getElementById(id);
      if (!canvas) continue;
      try {
        doc.addPage(); doc.setFontSize(12); doc.text(title, 40, 40);
        const chart = GX_STATE.charts[id];
        const image = chart?.toBase64Image?.() || canvas.toDataURL('image/png');
        doc.addImage(image, 'PNG', 40, 55, 740, 400);
      } catch (error) { console.warn(`Skipping ${title} chart in PDF`, error); }
    }

    doc.addPage(); doc.setFontSize(12); doc.text('Filtered Alert Records', 40, 40);
    const detailRows = records.map(r => [
      gxPdfText(r.campaign_raw), gxPdfText(r.player_id), gxPdfText(r.partner_name),
      gxPdfText(r.game_name || r.game_type || ''), gxPdfText(gxDateLabel(gxDateFor(r))),
      gxPdfText(gxRecordDetail(r)), r.schema_name, String(r.source_email_row ?? '')
    ]);
    doc.autoTable({ startY: 48,
      head: [['Campaign', 'Player ID', 'Partner', 'Game / Type', 'Date / Time (UTC)', 'Campaign Fields', 'Schema', 'Source Row']],
      body: detailRows,
      styles: { fontSize: 6.2, cellPadding: 3, overflow: 'linebreak', valign: 'top' },
      headStyles: { fillColor: [17, 17, 17], textColor: 255 },
      alternateRowStyles: { fillColor: [246, 246, 247] },
      columnStyles: { 0: { cellWidth: 105 }, 1: { cellWidth: 95 }, 2: { cellWidth: 75 },
        3: { cellWidth: 75 }, 4: { cellWidth: 82 }, 5: { cellWidth: 250 }, 6: { cellWidth: 42 }, 7: { cellWidth: 42 } },
      margin: { left: 30, right: 30, top: 48, bottom: 30 },
      showHead: 'everyPage', pageBreak: 'auto'
    });
    gxPdfFooter(doc);
    const name = 'galaxsys-risk-alert-report.pdf';
    doc.save(name);
    done(); status('Galaxsys PDF exported'); notify('PDF exported', name, 1);
  } catch (error) {
    showError('Galaxsys PDF export failed', error);
  }
}
