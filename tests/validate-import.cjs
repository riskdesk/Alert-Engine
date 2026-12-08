#!/usr/bin/env node
/* Full CSV import regression test. Usage: node tests/validate-import.cjs "Galaxsys alert.CSV" */
const fs = require('node:fs');
const path = require('node:path');
const { parseCsvRows } = require('../js/shared/csv.js');
const parser = require('../js/galaxsys/parser.js');

const file = process.argv[2] || path.resolve(__dirname, '../../Galaxsys alert.CSV');
if (!fs.existsSync(file)) throw new Error(`Sample CSV not found: ${file}`);
const source = fs.readFileSync(file, 'utf8');
console.time('CSV parsing');
const rows = parseCsvRows(source);
console.timeEnd('CSV parsing');
console.time('Galaxsys campaign parsing');
const result = parser.parseMatrix(rows);
console.timeEnd('Galaxsys campaign parsing');
const summary = {
  sourceRows: result.quality.source_rows,
  parsedRecords: result.records.length,
  campaigns: Object.keys(result.campaign_counts).length,
  schemas: Object.keys(result.schema_counts).length,
  malformedEmails: result.quality.malformed_emails,
  unknownSchemas: result.quality.unknown_schema_emails,
  csvWarnings: rows.csvWarnings || []
};
console.log(JSON.stringify(summary, null, 2));
if (summary.parsedRecords !== 25150 || summary.campaigns !== 18 || summary.schemas !== 12 ||
    summary.malformedEmails !== 0 || summary.unknownSchemas !== 0) {
  process.exitCode = 1;
  throw new Error('The Galaxsys CSV import regression test failed.');
}
console.log('PASS: all 25,150 alert records were imported from the Outlook CSV export.');
