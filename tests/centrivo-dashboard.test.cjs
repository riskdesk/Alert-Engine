const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CentrivoParser = require('../js/centrivo/parser.js');

const matrix = [
  ['Subject', 'Body', 'From: (Name)', 'To: (Name)'],
  ['Provider GGR Limit by Player',
    'The GGR of the following player has reached -13,968.00 EUR for Pragmatic provider. Player ID: 15607258 Partner: Azar777',
    'Digitain', 'Risk Team'],
  ['Deposit Comparing Tool',
    'An unusual deposit activity has been detected for Players\nPlayerId: 230105 PartnerId: 1210 - Daily Total Deposit Amount: 7150 Condition: Second Check.',
    'Digitain', 'Risk Team'],
  ['Jackpot Win Notification',
    'Please be informed that a jackpot win has been recorded. Rule: Jackpot Player ID: 11165097 Username (Cnrclk22) Provider Name: Amusnet Win Amount: 32,362.42 USD Round ID: 917141671352073052_1 Date: 2026-12-05 19:53:49 +00:00 Brand: GrandPashaBet',
    'Digitain', 'Risk Team']
];

function makeContext() {
  const parsed = CentrivoParser.parseMatrix(matrix);
  const workbook = { SheetNames: [], Sheets: {} };
  let savedExcel = '';
  let savedPdf = '';
  const doc = {
    pages: 1,
    internal: {
      getNumberOfPages() { return doc.pages; },
      pageSize: { getHeight: () => 595 }
    },
    setPage() {}, setFontSize() {}, setTextColor() {}, text() {},
    splitTextToSize(value) { return [value]; },
    autoTableSetDefaults() {},
    autoTable() { doc.lastAutoTable = { finalY: 220 }; },
    addPage() { doc.pages++; },
    addImage() {},
    save(name) { savedPdf = name; }
  };
  const context = vm.createContext({
    console, Date, Map, Set, Math, Number, String, Object, Array, JSON,
    window: { jspdf: { jsPDF: function () { return doc; } } },
    document: {},
    fmt: value => value == null ? '–' : String(value),
    done() {}, status() {}, notify() {},
    XLSX: {
      utils: {
        book_new: () => workbook,
        aoa_to_sheet: rows => ({ rows }),
        book_append_sheet: (wb, sheet, name) => { wb.Sheets[name] = sheet; wb.SheetNames.push(name); }
      },
      writeFile: (wb, name) => { savedExcel = name; }
    }
  });
  const root = path.join(__dirname, '..');
  vm.runInContext(fs.readFileSync(path.join(root, 'js/centrivo/dashboard.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/centrivo/exports.js'), 'utf8'), context);
  context.__parsed = parsed;
  context.__workbook = workbook;
  context.__doc = doc;
  context.__getSaved = () => ({ excel: savedExcel, pdf: savedPdf });
  vm.runInContext(`
    CT_STATE.fileName = 'centrivo-test.csv';
    CT_STATE.data = __parsed;
    CT_STATE.all = __parsed.records;
    CT_STATE.filtered = __parsed.records.slice();
    ctCurrentFilters = () => ({
      type: '', party: '', provider: '', player: '', username: '',
      currency: '', rule: '', search: '', from: '', to: ''
    });
    ctRenderDashboard = () => {};
  `, context);
  return context;
}

test('Centrivo alert type and event-date filters use only the source-supported event dates', () => {
  const context = makeContext();
  vm.runInContext(`
    ctCurrentFilters = () => ({
      type: 'Deposit Comparing Tool', party: '', provider: '', player: '', username: '',
      currency: '', rule: '', search: '', from: '', to: ''
    });
    ctApplyFilters();
  `, context);
  assert.equal(vm.runInContext('CT_STATE.filtered.length', context), 1);
  assert.equal(vm.runInContext('CT_STATE.filtered[0].player_id', context), '230105');

  vm.runInContext(`
    ctCurrentFilters = () => ({
      type: '', party: '', provider: '', player: '', username: '',
      currency: '', rule: '', search: '', from: '2026-12-01', to: '2026-12-31'
    });
    ctApplyFilters();
  `, context);
  assert.equal(vm.runInContext('CT_STATE.filtered.length', context), 1);
  assert.equal(vm.runInContext('CT_STATE.filtered[0].alert_type', context), 'Jackpot Win Notification');
});

test('Centrivo Excel export creates analytical and raw-source worksheets', () => {
  const context = makeContext();
  vm.runInContext('ctExportExcel()', context);
  const names = context.__workbook.SheetNames;
  assert.deepEqual(Array.from(names), [
    'Summary & KPIs', 'Alert Type Summary', 'Provider Summary', 'Alert Value Summary',
    'Partner Brand Summary', 'Filtered Alert Records', 'Raw Source Emails', 'Data Quality'
  ]);
  assert.equal(context.__getSaved().excel, 'centrivo-risk-alert-report.xlsx');
});

test('Centrivo PDF export executes the report layout and saves the PDF', () => {
  const context = makeContext();
  vm.runInContext('ctExportPdf()', context);
  assert.equal(context.__getSaved().pdf, 'centrivo-risk-alert-report.pdf');
  assert.ok(context.__doc.pages >= 2);
});
