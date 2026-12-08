const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsvRows } = require('../js/shared/csv.js');

test('reads commas and line breaks inside quoted multi-line cells', () => {
  const source = '"Subject","Body","Meta"\r\n' +
    '"New Gaming Alert","Dear CasinoRisk,\r\nThere is a new alert for Win Amount Campaign,\r\nGame,","tail"\r\n';
  const rows = parseCsvRows(source);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].length, 3);
  assert.match(rows[1][1], /Dear CasinoRisk,\nThere is a new alert/);
  assert.equal(rows[1][2], 'tail');
});

test('decodes escaped double quotes in quoted fields', () => {
  const rows = parseCsvRows('"Subject","Body"\n"Alert","Contains ""quoted"" text"');
  assert.equal(rows[1][1], 'Contains "quoted" text');
});

test('recovers completed columns when the final mailbox metadata field is truncated', () => {
  const rows = parseCsvRows('"Subject","Body","From"\r\n"Alert","Dear CasinoRisk,\r\nalert body","Nor');
  assert.equal(rows.length, 2);
  assert.equal(rows[1][0], 'Alert');
  assert.equal(rows[1][1], 'Dear CasinoRisk,\nalert body');
  assert.deepEqual(rows.csvWarnings, ['The last CSV field was truncated at end of file; completed cells in that row were retained.']);
});
