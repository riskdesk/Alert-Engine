# Centrivo Alert Engine — integration package

This package is a repository-root patch. Copy its contents into the root of `riskdesk/Alert-Engine`, preserving the included paths.

## Replace these existing files

- `index.html` — adds the Centrivo navigation tab, format help, view container, stylesheet, and script includes.
- `js/navigation.js` — routes the third tab, information panel, theme redraw, and chart resize.
- `js/router.js` — adds lazy loading for the Centrivo view.
- `js/alerts/events.js` — dispatches the existing shared upload, export, and reset actions to Centrivo while preserving Relum and Galaxsys branches.

## Add these new files

- `css/pages/centrivo.css`
- `pages/centrivo.html`
- `js/centrivo/parser.js`
- `js/centrivo/dashboard.js`
- `js/centrivo/exports.js`
- `js/centrivo/events.js`
- `tests/centrivo-parser.test.cjs`
- `tests/centrivo-dashboard.test.cjs`
- `docs/Centrivo-Format.md`

No existing Relum or Galaxsys parser, dashboard, exports, page fragment, or page stylesheet is replaced.

## Validation performed

- JavaScript syntax checks passed for every new or modified JavaScript file.
- Eight Centrivo parser, filter, and export tests passed.
- The production parser was run against the supplied raw CSV through the repository's shared CSV parsing algorithm: 4,835 source rows, 19 columns, 5,441 alert event records, 0 partial records, 6 records with event timestamps, and 5,435 records without event timestamps.
- The CSV reader preserved all 4,835 Body cells and did not report a truncated-file warning.

The PDF and Excel test cases exercise the report and workbook generation functions using library mocks. Final visual verification against the hosted GitHub Pages application and a real browser download using the CDN-hosted XLSX/jsPDF libraries remains a deployment/browser acceptance check.
