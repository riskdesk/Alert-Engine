/*
 * RFC 4180-style CSV reader for Outlook mailbox exports.
 * Handles quoted, multi-line Body fields, escaped quotes, commas and tabs
 * embedded inside quoted cells. Values remain strings for safe downstream
 * normalization (in particular, 64-bit identifiers).
 */
(function (root) {
  'use strict';

  function detectDelimiter(text) {
    const counts = { ',': 0, ';': 0, '\t': 0 };
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') { i++; continue; }
        quoted = !quoted;
      } else if (!quoted && (ch === '\r' || ch === '\n')) {
        break;
      } else if (!quoted && Object.prototype.hasOwnProperty.call(counts, ch)) {
        counts[ch]++;
      }
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }

  function parseCsvRows(source, delimiter) {
    let text = String(source == null ? '' : source).replace(/^\uFEFF/, '');
    const separator = delimiter || detectDelimiter(text);
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    let afterQuote = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else { quoted = false; afterQuote = true; }
        } else if (ch === '\r') {
          if (text[i + 1] === '\n') i++;
          field += '\n';
        } else {
          field += ch;
        }
        continue;
      }

      if (ch === '"' && field.length === 0 && !afterQuote) {
        quoted = true;
      } else if (ch === separator) {
        row.push(field);
        field = '';
        afterQuote = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        afterQuote = false;
      } else {
        // Permits harmless whitespace after a closing quote, while retaining
        // all regular characters in unquoted fields.
        if (!(afterQuote && /\s/.test(ch))) field += ch;
      }
    }

    // Outlook exports can be cut off in a trailing mailbox metadata column.
    // Keep the completed Subject/Body cells from that final row; the unclosed
    // field is treated as end-of-file content rather than invalidating 25k rows.
    if (quoted) {
      rows.csvWarnings = ['The last CSV field was truncated at end of file; completed cells in that row were retained.'];
      quoted = false;
    }
    if (field.length || row.length || afterQuote) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  root.parseCsvRows = parseCsvRows;
  if (typeof module !== 'undefined' && module.exports) module.exports = { parseCsvRows, detectDelimiter };
})(typeof window !== 'undefined' ? window : globalThis);
