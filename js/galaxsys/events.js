/* Galaxsys loading and module-specific events. Shared header/upload actions live in alerts/events.js. */
async function gxReadWorkbook(file) {
  if (/\.csv$/i.test(file.name)) return readCsv(file);
  window.CSV_IMPORT_WARNINGS = [];
  return XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false });
}

async function gxLoadFile(file) {
  try {
    if (!window.XLSX) throw new Error('The spreadsheet library did not load. Check your internet connection and reload the page.');
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) throw new Error('Unsupported format. Upload a .csv, .xlsx or .xls file.');
    if (!file.size) throw new Error('The selected file is empty.');
    loading('Reading Galaxsys file', `${file.name} · ${(file.size / 1048576).toFixed(1)} MB`, 5);
    status(`Reading ${file.name}…`);
    await tick();
    const workbook = await gxReadWorkbook(file);
    if (!workbook.SheetNames?.length) throw new Error('No worksheets were found in the selected file.');
    let parsed = null;
    let parseError = null;
    for (const sheetName of workbook.SheetNames) {
      const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
        header: 1, defval: '', raw: false, blankrows: false
      });
      try { parsed = GalaxsysParser.parseMatrix(matrix); break; }
      catch (error) { parseError = error; }
    }
    loading('Parsing campaign alerts', 'Identifying campaign names and tab-separated schemas…', 25);
    await tick();
    if (!parsed) throw parseError || new Error('No sheet contains a Galaxsys Body column.');
    if (!parsed.records.length) {
      const q = parsed.quality;
      const sampleErrors = Object.entries(q.error_counts || {}).map(([key, value]) => `${key}: ${value}`).join(', ');
      throw new Error(`No valid Galaxsys alert records were found. Source rows: ${q.source_rows}; emails with greeting: ${q.emails_with_greeting}; malformed emails: ${q.malformed_emails}; unknown schemas: ${q.unknown_schema_emails}.${sampleErrors ? ` Parser details: ${sampleErrors}.` : ''} The import now reads quoted multi-line CSV fields; verify the original export has a Subject and Body column.`);
    }
    loading('Building Galaxsys dashboard', `${parsed.records.length.toLocaleString()} records`, 90);
    await tick();
    GX_STATE.fileName = file.name;
    GX_STATE.data = parsed;
    GX_STATE.all = parsed.records;
    GX_STATE.filtered = parsed.records.slice();
    GX_STATE.page = 0;
    syncAppChrome(); // reveal the active provider container before Chart.js measures canvases
    gxBuildFilters();
    gxRenderDashboard();
    syncAppChrome();
    // Match Relum's status wording and presentation; the shared #status element
    // supplies the same font, size, color, alignment and position for both modules.
    status(`Galaxsys: ${GX_STATE.all.length.toLocaleString()} alerts loaded`);
    done();
    const importNote = (window.CSV_IMPORT_WARNINGS || []).length ? ' The final, incomplete mailbox metadata field was safely ignored; all alert Body cells were retained.' : '';
    notify('Galaxsys file loaded', `${parsed.records.length.toLocaleString()} records parsed from ${file.name}.${importNote}`, 1);
  } catch (error) {
    done();
    showError('Galaxsys upload failed', error);
    syncAppChrome();
  }
}

function initGalaxsys() {
  gxInitDashboard();

  // Keep the shared header status in Relum's format even when the app shell
  // refreshes it after switching tabs or resetting another module.
  const statusNode = document.querySelector('#status');
  if (statusNode && !statusNode.dataset.gxFormatObserver) {
    statusNode.dataset.gxFormatObserver = '1';
    new MutationObserver(() => {
      if (window.ACTIVE_MODULE !== 'galaxsys') return;
      const match = statusNode.textContent.match(/^Galaxsys: .*? · ([\d,]+) records$/);
      if (match) statusNode.textContent = `Galaxsys: ${match[1]} alerts loaded`;
    }).observe(statusNode, { childList: true, characterData: true, subtree: true });
  }

  // Relum calls these items "alerts". Keep the Galaxsys result counter wording
  // identical while preserving the campaign-specific filtering logic.
  const countNode = document.querySelector('#gxFilterCount');
  if (countNode && !countNode.dataset.gxFormatObserver) {
    countNode.dataset.gxFormatObserver = '1';
    new MutationObserver(() => {
      const currentText = countNode.textContent;
      const formattedText = currentText.replace(/ records match$/, ' alerts match');
      if (formattedText !== currentText) countNode.textContent = formattedText;
    }).observe(countNode, { childList: true, characterData: true, subtree: true });
  }
}
