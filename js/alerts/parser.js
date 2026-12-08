// Relum alerts: Data-field extraction, row normalisation, file import.
// The upload is the raw mailbox export, used exactly as it comes.
function parseData(t) {
  const out = {}; const start = t.indexOf('Anomaly Type');
  t = t.slice(start < 0 ? 0 : start).split(/Please review/i)[0];
  const matches = [...t.matchAll(KRE)];
  matches.forEach((match, i) => {
    const field = KMAP[match[1].toLowerCase()];
    const end = i + 1 < matches.length ? matches[i + 1].index : t.length;
    const value = t.slice(match.index + match[0].length, end).trim();
    if (field && value && out[field] == null) out[field] = value;
  });
  return out;
}
const ALERT_RE = /(Anomaly Type|Rule Name|Player ?Id)\s*:/i;
const isAlert = (subject, body) => ALERT_RE.test(body) || /^\s*Alert:/i.test(subject);
function norm(n, subject, data, to) {
  const record = { n, subject: subject.trim(), to: to.trim(), raw: data.replace(/\r\n?/g, '\n').trim(), ...parseData(data) };
  delete record._round;
  for (const [key, idKey] of [['project','projectId'], ['provider','providerId'], ['game','gameId']]) {
    const match = /^(\d+)\s*\/\s*(.+)$/.exec(record[key] || '');
    if (match) { record[idKey] = record[idKey] || match[1]; record[key] = match[2].trim(); }
  }
  for (const key of ['ggr','bet','win','mult','consec','dev']) if (record[key] != null) {
    const value = parseFloat(String(record[key]).replace(/[^\d.\-]/g, '')); record[key] = isNaN(value) ? null : value;
  }
  const date = parseDate(record.date);
  if (date && !isNaN(date)) {
    record.day = `${date.getFullYear()}-${p2(date.getMonth()+1)}-${p2(date.getDate())}`;
    record.hour = p2(date.getHours());
    record.dateTime = record.day + ' ' + record.hour + ':' + p2(date.getMinutes()) + ':' + p2(date.getSeconds());
  }
  if (!record.anomaly) record.anomaly = record.subject.replace(/^Alert:\s*|\s*Detected$/gi, '');
  return record;
}
const normHeader = column => String(column).toLowerCase().replace(/[^a-z]/g, '');
async function readCsv(file) {
  const buffer = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buffer);
  if ((text.match(/\uFFFD/g) || []).length > 5) text = new TextDecoder('windows-1252').decode(buffer);
  text = text.replace(/^\uFEFF/, '');
  if (typeof parseCsvRows !== 'function') throw Error('The CSV reader did not load. Refresh the page and try again.');
  const rows = parseCsvRows(text);
  window.CSV_IMPORT_WARNINGS = rows.csvWarnings || [];
  if (!rows.length) throw Error('The selected CSV file contains no rows.');
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  return { SheetNames: ['CSV'], Sheets: { CSV: sheet } };
}
function findAlertSheet(workbook) {
  for (const name of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: '', raw: false });
    const headerIndex = rows.slice(0, 30).findIndex(row => row.some(cell => normHeader(cell) === 'subject'));
    if (headerIndex >= 0 || rows.slice(0, 50).some(row => row.some(cell => /Anomaly Type/i.test(cell)))) return { aoa: rows, hi: headerIndex };
  }
  return null;
}
function findColumns(aoa, headerIndex) {
  const headers = headerIndex >= 0 ? aoa[headerIndex].map(normHeader) : [];
  const sample = aoa.slice(headerIndex + 1, headerIndex + 300);
  const width = Math.max(...aoa.slice(0, 300).map(row => row.length));
  const hasAlert = column => sample.some(row => ALERT_RE.test(String(row[column] ?? '')));
  const byContent = regex => {
    let best = -1, count = 0;
    for (let column = 0; column < width; column++) {
      const found = sample.filter(row => regex.test(String(row[column] ?? ''))).length;
      if (found > count) { count = found; best = column; }
    }
    return best;
  };
  const named = (...names) => { for (const name of names) { const index = headers.indexOf(name); if (index >= 0) return index; } return -1; };
  let bodyIndex = named('body','data','message','text','content','details');
  if (bodyIndex < 0 || !hasAlert(bodyIndex)) bodyIndex = byContent(/Anomaly Type|Rule Name|Player ?Id|Provider/i);
  let subjectIndex = named('subject'); if (subjectIndex < 0) subjectIndex = byContent(/^\s*Alert:/i);
  return { bodyIndex, subjectIndex, toIndex: named('toname','to','toaddress'), nIndex: named('n','no','number') };
}
async function load(file) {
  try {
    if (!window.XLSX) throw Error('The spreadsheet library did not load. Check your internet connection and reopen the file.');
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) throw Error(`"${file.name}" is not supported. Upload a .csv, .xlsx or .xls file.`);
    if (!file.size) throw Error(`"${file.name}" is empty.`);
    loading('Reading file', file.name + ' (' + (file.size/1048576).toFixed(1) + ' MB)', 5); status('Reading ' + file.name + '…'); await tick();
    const workbook = /\.csv$/i.test(file.name) ? await readCsv(file) : XLSX.read(await file.arrayBuffer(), { type: 'array' });
    loading('Reading file', 'Converting sheet…', 15); await tick();
    const found = findAlertSheet(workbook);
    if (!found) throw Error(`Could not find the alert columns in any sheet (${workbook.SheetNames.join(', ')}). The file needs a Subject column and a Body (or Data) column.`);
    const { aoa, hi } = found, columns = findColumns(aoa, hi);
    if (columns.bodyIndex < 0) throw Error(`No column contains alert details. Columns found: ${(hi >= 0 ? aoa[hi] : []).map(cell => '"'+cell+'"').join(', ') || 'none'}.`);
    const out = [], bodyRows = aoa.slice(hi + 1);
    Q = { read: 0, parsed: 0, skipped: 0, nonAlert: 0, noDate: 0, noPlayer: 0 };
    for (let i = 0; i < bodyRows.length; i++) {
      const row = bodyRows[i]; if (!row.some(cell => String(cell).trim())) continue;
      Q.read++;
      const body = String(row[columns.bodyIndex] ?? ''), subject = String(row[columns.subjectIndex] ?? '');
      if (!body.trim()) { Q.skipped++; continue; }
      if (!isAlert(subject, body)) { Q.nonAlert++; continue; }
      const number = columns.nIndex >= 0 && String(row[columns.nIndex] ?? '').trim() !== '' ? row[columns.nIndex] : i + 1;
      const record = norm(number, subject, body, columns.toIndex >= 0 ? String(row[columns.toIndex] ?? '') : '');
      out.push(record); Q.parsed++; if (!record.day) Q.noDate++;
      if (i % 2000 === 0) { loading('Parsing alerts', `${i.toLocaleString()} of ${bodyRows.length.toLocaleString()} rows`, 15 + Math.round(i / bodyRows.length * 75)); await tick(); }
    }
    if (!out.length) throw Error(`Found ${Q.read} rows but none had readable alert details in column ${columns.bodyIndex + 1}.`);
    loading('Building analytics', 'Charts and tables…', 95); await tick();
    ALL = out; syncAppChrome(); buildFilters(); ['#app','#bar'].forEach(selector => $(selector).classList.remove('hide'));
    $('#bar').classList.remove('hide'); apply(); done(); syncAppChrome(); status(`Relum: ${file.name} · ${Q.parsed.toLocaleString()} alerts`);
    const skipped = Q.skipped + Q.nonAlert;
    notify('File loaded', `${Q.parsed.toLocaleString()} alerts parsed` + (skipped ? `, ${skipped} other emails skipped (not alerts).` : '.'), 1);
  } catch (error) { showError('Could not load file', error); $('#file').value = ''; }
}
