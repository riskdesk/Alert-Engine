# Centrivo Alert Engine — source format and implementation notes

## Accepted source file

The Centrivo module reads the original Outlook mailbox export in `.csv`, `.xlsx`, or `.xls` format. It searches each worksheet for a header row containing both `Subject` and `Body` (the uploaded source uses the first row). It does not require columns to be deleted, renamed, or rearranged.

The uploaded CSV contains these 19 columns:

1. `Subject`
2. `Body`
3. `From: (Name)`
4. `From: (Address)`
5. `From: (Type)`
6. `To: (Name)`
7. `To: (Address)`
8. `To: (Type)`
9. `CC: (Name)`
10. `CC: (Address)`
11. `CC: (Type)`
12. `BCC: (Name)`
13. `BCC: (Address)`
14. `BCC: (Type)`
15. `Billing Information`
16. `Categories`
17. `Importance`
18. `Mileage`
19. `Sensitivity`

`Subject` classifies the alert family. `Body` is parsed into typed fields while its complete original text and all source columns are retained for the record drill-down and exports.

## Alert families and extracted information

| Subject / alert family | Body fields extracted |
|---|---|
| Provider GGR Limit by Player | Player ID, username where present, partner, provider, GGR amount and currency |
| Provider Total GGR Limit | Partner, provider, total GGR amount and currency |
| Deposit Comparing Tool | One event per `PlayerId` block: Player ID, Partner ID, Daily Total Deposit Amount, Condition |
| Balance Adjustment Notification | Player ID, username, adjustment type, amount and currency, balance type, operation type, calculation mode, rule, brand, creator, and configured threshold where present |
| Jackpot Win Notification | Player ID, username, provider, win amount and currency, round ID, event timestamp, brand, rule, creator, and configured threshold where present |

### Multi-player deposits

A single Deposit Comparing Tool email can contain several `PlayerId` / `PartnerId` blocks. Each block is normalized as an individual alert event and retains the same `Source Email Row`. The dashboard KPI and summary tables distinguish event records from source email rows.

### Dates and date presets

The supplied CSV has no general Outlook sent/received timestamp column. A reliable event timestamp is present only in Jackpot Win Notification bodies. The parser does not infer dates for other alert types.

The first four preset controls are:

- **All data** — clears the date range while retaining other selected filters.
- **Last 30 days** — uses the most recent event date found in the file as the range end.
- **Last 7 days** — uses the same data-relative end date.
- **Clear filters** — clears all Centrivo filters.

Date ranges and presets include only records with parsed event timestamps. The dashboard explicitly displays date coverage so the partial timeline is not mistaken for the full alert population.

## Investigation filters

- Alert type — isolates one of the five Centrivo alert families.
- Partner / brand — matches the partner or brand captured in the Body; Partner ID is used when no partner name or brand is present.
- Provider — filters records with a parsed provider.
- Player ID — partial text search of the player identifier.
- Username — partial text search of the captured username.
- Currency — filters only when a currency is explicitly present in the source.
- Rule / condition — filters by rule name, deposit condition, or adjustment type.
- Search all fields — searches normalized fields, the original Body, and source metadata.
- Event date from / to — restricts to actual parsed event dates; undated events are excluded when a date bound is active.

## Analytics

The dashboard includes KPIs for source emails, event records, identified players, partners / brands, providers, and date coverage. Its charts show alert records by type, provider, partner / brand, and dated jackpot notifications. Analytical tables summarize alert types, providers and their separate value metrics, partners / brands, and alert-value distributions grouped by alert type, metric, party, provider, rule/condition, and currency.

Amounts from different metrics, alert families, and currencies are kept in separate groups. Deposit amounts are not assigned a currency because the source Body does not specify one.

## Parsing and quality policy

- Original Subject, Body, source row number, and original source columns are retained.
- Deposit emails with multiple player blocks expand to event records without losing their source email link.
- Exact duplicate full rows are removed. Same Subject + Body messages with differing source metadata are retained and marked as possible repeated content.
- A non-empty alert Body that cannot be fully parsed is retained as a partial record for investigation; it is not silently discarded.
- Identifiers such as Player ID, Partner ID, and Round ID are kept as text to avoid numeric precision loss.
- CSV decoding uses the repository's shared reader, including its UTF-8 / Windows-1252 fallback. Workbook parsing is chunked and yields to the browser between chunks.

## Exports

Excel reuses the existing XLSX dependency and creates Summary & KPIs, Alert Type Summary, Provider Summary, Alert Value Summary, Partner Brand Summary, Filtered Alert Records, Raw Source Emails, and Data Quality sheets. PDF reuses the existing jsPDF and AutoTable dependencies and includes KPIs, analytical tables, charts, and filtered records.

All file processing is performed in the browser. The supplied test export produced 4,835 source email rows and 5,441 event records.
