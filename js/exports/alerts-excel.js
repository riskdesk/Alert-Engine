// Relum alerts: multi-sheet Excel workbook (SheetJS).
const sheetRows = (columns, rows) => [columns.map(column => column[1]), ...rows.map(row => columns.map(([key]) => row[key] ?? ''))];
function exportXls() {
  status('Building Excel…');
  try {
    const workbook = XLSX.utils.book_new();
    const add = (name, aoa, autofilter) => {
      const sheet = XLSX.utils.aoa_to_sheet(aoa);
      sheet['!cols'] = (aoa.find(row => row.length > 2) || aoa[0]).map(() => ({ wch: 20 }));
      for (const address in sheet) if (sheet[address].t === 'n' && address[0] !== '!') sheet[address].z = '#,##0.00';
      if (autofilter) sheet['!autofilter'] = { ref: sheet['!ref'] };
      XLSX.utils.book_append_sheet(workbook,sheet,name);
    };
    const section = (title,columns,rows) => [[title],...sheetRows(columns,rows),[]];
    add('Summary & KPIs',[['Risk Analysis – Alert Report'],['Generated',new Date().toLocaleString()],['Filters',filterText()],[],['Metric','Value'],...kpiList().map(([label,value]) => [label,value ?? ''])]);
    add('Subject & Anomaly Analytics',[...section('Subjects',SC,grp(ROWS,'subject')),...section('Anomaly types',GC,grp(ROWS,'anomaly'))]);
    add('Rules, Players & Projects',[...section('Rules',GC,grp(ROWS,'rule')),...section('Players',GC,grp(ROWS.filter(row => row.player),'player')),...section('Projects',GC,grp(ROWS,'project'))]);
    add('Providers & Games',[...section('Providers',GC,grp(ROWS,'provider')),...section('Game categories',GC,grp(ROWS,'category')),...section('Games',GC,grp(ROWS.filter(row => row.game),'game'))]);
    add('Filtered Alerts',[...sheetRows(RC,ROWS),['Total','','','','','','','','','','','',...['ggr','bet','win'].map(key => st(ROWS,key)?.sum ?? '')]],1);
    XLSX.writeFile(workbook,'risk-alert-analytics.xlsx'); done(); status('Excel exported'); notify('Excel exported','risk-alert-analytics.xlsx',1);
  } catch (error) { showError('Excel export failed',error); }
}
