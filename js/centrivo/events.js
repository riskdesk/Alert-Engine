/* Centrivo file loading. The generic upload drop zone dispatches here via active-module routing. */
async function ctReadWorkbook(file) {
  if (/\.csv$/i.test(file.name)) return readCsv(file);
  window.CSV_IMPORT_WARNINGS = [];
  return XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
}

async function ctLoadFile(file) {
  try {
    if (!window.XLSX) throw new Error('The spreadsheet library did not load. Check your internet connection and reload the page.');
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) throw new Error('Unsupported format. Upload a .csv, .xlsx or .xls file.');
    if (!file.size) throw new Error('The selected file is empty.');

    loading('Reading Centrivo file', `${file.name} · ${(file.size / 1048576).toFixed(1)} MB`, 5);
    status(`Reading ${file.name}…`);
    await tick();

    const workbook = await ctReadWorkbook(file);
    if (!workbook.SheetNames?.length) throw new Error('No worksheets were found in the selected file.');

    let parsed = null;
    let parseError = null;
    for (const sheetName of workbook.SheetNames) {
      const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
        header: 1, defval: '', raw: false, blankrows: false
      });
      try {
        loading('Parsing Centrivo alert records', `Scanning sheet: ${sheetName}`, 20);
        parsed = await CentrivoParser.parseMatrixAsync(matrix, {
          chunkSize: 400,
          onProgress: (processed, total) => {
            const progress = total ? Math.min(85, 20 + Math.round(processed / total * 65)) : 85;
            loading('Parsing Centrivo alert records', `${sheetName} · ${processed.toLocaleString()} / ${total.toLocaleString()} rows`, progress);
          }
        });
        break;
      } catch (error) {
        parseError = error;
      }
    }
    if (!parsed) throw parseError || new Error('No sheet contains both Subject and Body columns.');
    if (!parsed.records.length) throw new Error('The file contains the Subject and Body columns, but no non-empty alert Body records were found.');

    loading('Building Centrivo dashboard', `${parsed.records.length.toLocaleString()} alert records`, 92);
    await tick();
    CT_STATE.fileName = file.name;
    CT_STATE.data = parsed;
    CT_STATE.all = parsed.records;
    CT_STATE.filtered = parsed.records.slice();
    CT_STATE.page = 0;
    CT_STATE.sortKey = 'source_row';
    CT_STATE.sortAsc = false;

    syncAppChrome();
    ctBuildFilters();
    ctRenderDashboard();
    syncAppChrome();
    done();

    const quality = parsed.quality;
    const note = quality.partial_records
      ? ` ${quality.partial_records.toLocaleString()} records were retained with partial extraction and remain available in the raw Body drill-down.`
      : '';
    notify('Centrivo file loaded',
      `${parsed.records.length.toLocaleString()} alert records extracted from ${quality.source_emails.toLocaleString()} source emails.${note}`, 1);
  } catch (error) {
    done();
    showError('Centrivo upload failed', error);
    syncAppChrome();
  }
}
