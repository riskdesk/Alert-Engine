# Risk Analysis Tool – Relum & Galaxsys Alerting

Browser-based casino risk alert analytics. The Relum module remains available; Galaxsys is now implemented as a campaign-driven module. Both providers use the same app header, Upload / Export / Reset actions and upload drop area. Their filter bars and analytics dashboards become provider-specific only after a file is loaded. Alert files are parsed and analysed locally in the browser and are not sent to a server.

## Run locally

Requirements: Python 3 (for the static web server) and a modern browser. External libraries (SheetJS, Chart.js, jsPDF, AutoTable and IBM Plex Sans) are loaded from their CDNs, so the browser needs an internet connection when opening the dashboard.

```bash
python -m http.server 8123
```

Open [http://localhost:8123](http://localhost:8123). Do not open `index.html` directly with `file://`; the page fragments are loaded with `fetch`.

## Galaxsys upload

1. Select the **Galaxsys** tab. The shared header and upload area remain in the same position and use the same controls as Relum.
2. Click **Upload file** or drop the original Galaxsys Outlook export into the shared upload area.
3. Upload `.csv`, `.xlsx` or `.xls`. Keep the original `Subject` and `Body` columns and do not flatten or edit the text inside `Body`.
4. Use Campaign, Partner, Player ID, Game / Game Type, free-text and UTC date filters.
5. Select a row in **Filtered alert records** to inspect the exact source fields and the original email body.
6. Export the current filtered result to Excel or PDF.

The shared email Subject (typically `New Gaming Alert`) is not used to classify Galaxsys alert types. Classification is based on the exact campaign line following `Dear CasinoRisk,`:

```text
There is a new alert for <Campaign Name>,
```

The parser then reads the embedded tab-separated header and uses it to identify the applicable schema. The CSV reader handles quoted fields containing line breaks, commas, tabs and escaped quotes. It also recovers complete Subject / Body values if the export is cut off in a trailing, nonessential mailbox-metadata field. It supports all 18 campaign names and all 12 documented schemas, including campaigns that have more than one schema. Tracking URLs can appear on a separate line or directly before the greeting / first data value. The parser removes tracking URLs, ignores footer content, stops at blank lines or a column-count mismatch, and preserves empty final data values.

### Field handling

- Player ID is kept as text.
- Round ID and Cycle ID are kept as text to prevent precision loss for 64-bit values that exceed JavaScript's safe integer range.
- Amounts, multipliers, odds and counts are converted to numeric values.
- UTC dates in `MM/DD/YYYY HH:MM:SS` and `YYYY-MM-DD HH:MM` forms are normalized to ISO-8601 UTC strings.
- Original campaign names, schema names, raw fields, source email row numbers and source message bodies are retained for traceability.

### Galaxsys Excel workbook

- **Summary & KPIs** – report metadata, active filters and totals.
- **Campaign Summary** – record counts and available financial metrics by campaign.
- **Partner Summary** – counts and available financial metrics by partner.
- **Game Summary** – counts and available financial metrics by game / game type.
- **Filtered Alerts** – complete normalized fields for every row matching the active filters.
- **Data Quality** – parser-quality counters and unrecognized campaigns.

### Galaxsys PDF report

Includes report metadata, active filters, KPIs, campaign summary, chart snapshots and the filtered alert detail table. The table retains campaign fields in a compact detail column and includes the schema and source email row for audit traceability.

## Existing Relum module

The Relum tab and its upload, filtering, dashboard, Excel and PDF workflows remain available. Its existing mailbox-export format is described in the information popover beside the tab switcher.

## Project structure

```text
index.html
pages/
  relum.html
  galaxsys.html
  under-construction.html       # retained fallback view
css/
  variables.css
  global.css
  layout.css
  components.css
  navigation.css
  responsive.css
  pages/
    relum.css
    galaxsys.css
    under-construction.css
js/
  shared/                       # shared DOM, CSV, formatting, loading and helpers
    csv.js                      # quoted multi-line RFC-style CSV reader
  alerts/                       # existing Relum parser, filters, analytics and rendering
  exports/                      # existing Relum exports
  galaxsys/
    parser.js                   # campaign and schema driven Body parser
    dashboard.js                # Galaxsys state, filters, KPIs, charts and tables
    exports.js                  # Galaxsys Excel and PDF exports
    events.js                   # Galaxsys file parsing and dashboard initialization
  alerts/events.js              # shared header actions and active-module upload dispatch
  components.js
  router.js
  navigation.js
  app.js
tests/
  csv-reader.test.cjs           # multi-line, escaped-quote and truncated-tail CSV tests
  galaxsys-parser.test.cjs      # campaign and schema parser tests
  validate-import.cjs           # full CSV import regression test
  validate_sample.py            # independent source-format validation
```

## Testing

Run the parser and CSV-reader unit tests (Node.js 18+ recommended; no npm dependencies are required):

```bash
npm test
```

Run the end-to-end CSV reader + campaign parser check against the original mailbox export:

```bash
node tests/validate-import.cjs "/path/to/Galaxsys alert.CSV"
```

Run the independent Python source-format check as well:

```bash
python tests/validate_sample.py "/path/to/Galaxsys alert.CSV"
```

The supplied sample contains 25,150 alert rows. Its final CSV mailbox-metadata field is cut off at end-of-file, but the final Subject and Body fields are complete. The importer records this as a recovery note and preserves the complete alert. The full CSV import regression test returns **25,150 records, 18 campaign names, 12 schemas and 0 malformed alert bodies**.

## Publishing

The application is static. Publish the project root through GitHub Pages (Settings → Pages → Build and deployment → Deploy from a branch or GitHub Actions). For deployment from a branch, select `main` and `/ (root)`.
