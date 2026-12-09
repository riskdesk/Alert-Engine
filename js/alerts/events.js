// Shared app actions plus Relum view events. The upload area and header actions
// are provider-neutral; the active module receives the selected file/actions.
function initAlerts() {
  $('#pPrev').onclick = () => { page = Math.max(0, page - 1); drawRec(); };
  $('#pNext').onclick = () => { page++; drawRec(); };
  $('#gBy').innerHTML = GROUPS.map(group => `<option value="${group[0]}">${group[1]}</option>`).join('');
  $('#gBy').onchange = drawGroup;
  $('#dSel').onchange = drawDrill;
}

function syncAppChrome() {
  const module = window.ACTIVE_MODULE || 'relum';
  const isGalaxsys = module === 'galaxsys';
  const isCentrivo = module === 'centrivo';
  const hasData = isGalaxsys ? (typeof GX_STATE !== 'undefined' && !!GX_STATE.data)
    : isCentrivo ? (typeof CT_STATE !== 'undefined' && !!CT_STATE.data)
      : ALL.length > 0;

  $('#sharedUploadPanel').classList.toggle('hide', hasData);
  $('#viewRelum').classList.toggle('hide', isGalaxsys || isCentrivo || !hasData);
  $('#viewGalaxsys').classList.toggle('hide', !isGalaxsys || !hasData);
  $('#viewCentrivo')?.classList.toggle('hide', !isCentrivo || !hasData);
  $('#bPdf').disabled = !hasData;
  $('#bXls').disabled = !hasData;
  $('#bar')?.classList.toggle('hide', isGalaxsys || isCentrivo || !ALL.length);

  if (!hasData) status('No file loaded');
  else if (isGalaxsys) status(`Galaxsys: ${GX_STATE.fileName} · ${GX_STATE.all.length.toLocaleString()} records`);
  else if (isCentrivo) status(`Centrivo: ${CT_STATE.fileName} · ${CT_STATE.all.length.toLocaleString()} alert records`);
  else status(`Relum: ${ALL.length.toLocaleString()} alerts loaded`);
}

function uploadForActiveModule(file) {
  if (!file) return;
  const module = window.ACTIVE_MODULE || 'relum';
  if (module === 'galaxsys') gxLoadFile(file);
  else if (module === 'centrivo') ctLoadFile(file);
  else load(file);
}

function clearRelumData() {
  ALL = [];
  ROWS = [];
  Object.values(charts).forEach(chart => chart?.destroy());
  charts = {};
  Q = { read: 0, parsed: 0, skipped: 0, nonAlert: 0, noDate: 0, noPlayer: 0 };
  page = 0;
  $('#file').value = '';
  $('#app')?.classList.add('hide');
  $('#bar')?.classList.add('hide');
}

$('#bUpload').onclick = () => $('#file').click();
$('#file').onchange = event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (file) uploadForActiveModule(file);
};
$('#bXls').onclick = () => {
  const module = window.ACTIVE_MODULE || 'relum';
  if (module === 'galaxsys') {
    if (!GX_STATE.filtered.length) return showError('Nothing to export', Error('No Galaxsys records match the current filters.'));
    loading('Building Galaxsys Excel workbook');
    setTimeout(gxExportExcel, 50);
    return;
  }
  if (module === 'centrivo') {
    if (!CT_STATE.filtered.length) return showError('Nothing to export', Error('No Centrivo records match the current filters.'));
    loading('Building Centrivo Excel workbook');
    setTimeout(ctExportExcel, 50);
    return;
  }
  if (!ROWS.length) return showError('Nothing to export', Error('No alerts match the current filters.'));
  loading('Building Excel workbook');
  setTimeout(exportXls, 50);
};
$('#bPdf').onclick = () => {
  if (!window.jspdf?.jsPDF) return showError('PDF export failed', Error('The PDF library did not load. Check your internet connection.'));
  const module = window.ACTIVE_MODULE || 'relum';
  if (module === 'galaxsys') {
    if (!GX_STATE.filtered.length) return showError('Nothing to export', Error('No Galaxsys records match the current filters.'));
    loading('Building Galaxsys PDF report', 'Preparing the summary and alert table…');
    setTimeout(gxExportPdf, 50);
    return;
  }
  if (module === 'centrivo') {
    if (!CT_STATE.filtered.length) return showError('Nothing to export', Error('No Centrivo records match the current filters.'));
    loading('Building Centrivo PDF report', 'Preparing analytical summary, charts and alert table…');
    setTimeout(ctExportPdf, 50);
    return;
  }
  if (!ROWS.length) return showError('Nothing to export', Error('No alerts match the current filters.'));
  loading('Building PDF report', 'Rendering tables and charts…');
  setTimeout(exportPdf, 50);
};
$('#bReset').onclick = () => {
  const module = window.ACTIVE_MODULE || 'relum';
  if (module === 'galaxsys') gxClearData();
  else if (module === 'centrivo') ctClearData();
  else clearRelumData();
  syncAppChrome();
};

const sharedDrop = $('#sharedDrop');
$('#sharedDrop').addEventListener('click', () => $('#file').click());
$('#sharedDrop').addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); $('#file').click(); }
});
['dragenter', 'dragover'].forEach(type => sharedDrop.addEventListener(type, event => {
  event.preventDefault();
  sharedDrop.classList.add('over');
}));
['dragleave', 'drop'].forEach(type => sharedDrop.addEventListener(type, event => {
  event.preventDefault();
  sharedDrop.classList.remove('over');
}));
sharedDrop.addEventListener('drop', event => {
  const file = event.dataTransfer?.files?.[0];
  if (file) uploadForActiveModule(file);
});
