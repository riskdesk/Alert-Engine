#!/usr/bin/env python3
"""Validate a real Galaxsys mailbox CSV against the provided ingestion specification.

Usage: python tests/validate_sample.py "/path/to/Galaxsys alert.CSV"
No third-party packages are required.
"""
import csv
import re
import sys
from collections import Counter

EXPECTED_CAMPAIGNS = {
    'MultiplierAndWin Campaign', 'Consecutive canceles Campaign', 'Over Average Bet Edited Campaign',
    'Win Amount Campaign', 'Consecutive Wins Campaign', 'GGR By player Campaign', 'Negative by Game Campaign',
    'Crush game alert Campaign', 'Suspicious bet Amount Campaign', 'Multiplier&Win Campaign',
    'Multiplier&Win_Slot Campaign', 'Suspicious Players List Campaign', 'CrownCoin_MultiplayerAndWin Campaign',
    'Multiplier&Win/Bingo Campaign', 'Multiplier&Win_Crowncoins Campaign', 'Bonus bets Campaign',
    'Multiplier&Win_And Slot Campaign', 'Over Average Bet slot Campaign'
}

def split_header(line):
    values = [value.strip() for value in line.split('\t')]
    while values and not values[-1]:
        values.pop()
    return values

def split_data(line):
    values = line.split('\t')
    # One final tab is Outlook/export padding; a preceding empty cell is data.
    if line.endswith('\t') and values and values[-1] == '':
        values.pop()
    return [value.strip() for value in values]

def strip_tracking(line):
    return re.sub(r'^\s*<?https?://[^\s>]+>?[ \t]*', '', line, flags=re.I)

def main(path):
    campaigns = Counter()
    schemas = set()
    data_records = 0
    emails_without_records = 0
    malformed = []
    rows_read = 0
    with open(path, 'r', encoding='utf-8-sig', newline='') as handle:
        reader = csv.DictReader(handle)
        if 'Body' not in (reader.fieldnames or []):
            raise SystemExit('CSV header must contain a Body column.')
        for source_row, row in enumerate(reader, start=2):
            rows_read += 1
            body = row.get('Body') or ''
            start = body.find('Dear CasinoRisk,')
            if start < 0:
                malformed.append((source_row, 'greeting_not_found'))
                emails_without_records += 1
                continue
            lines = body[start:].replace('\r\n', '\n').replace('\r', '\n').split('\n')
            match = re.match(r'^There is a new alert for (.*?),\s*$', lines[1].strip()) if len(lines) > 1 else None
            if not match or len(lines) < 4:
                malformed.append((source_row, 'campaign_or_header_not_found'))
                emails_without_records += 1
                continue
            campaign = match.group(1).strip()
            campaigns[campaign] += 0
            header = split_header(lines[3])
            schemas.add(tuple(header))
            count = 0
            for line in lines[4:]:
                if not line.strip():
                    break
                values = split_data(strip_tracking(line))
                if len(values) != len(header):
                    malformed.append((source_row, f'column_count_mismatch:{len(header)}:{len(values)}'))
                    break
                count += 1
                campaigns[campaign] += 1
                data_records += 1
            if not count:
                emails_without_records += 1
    unknown = set(campaigns) - EXPECTED_CAMPAIGNS
    print(f'CSV emails / rows: {rows_read:,}')
    print(f'Parsed alert records: {data_records:,}')
    print(f'Distinct campaign names: {len(campaigns)}')
    print(f'Distinct normalized schemas: {len(schemas)}')
    print(f'Emails without a valid data row: {emails_without_records:,}')
    print(f'Malformed email bodies: {len(malformed):,}')
    print('Campaign record counts:')
    for campaign, count in campaigns.most_common():
        print(f'  {count:>6,}  {campaign}')
    if unknown:
        print('Unexpected campaign names:', ', '.join(sorted(unknown)))
    if len(campaigns) != 18 or len(schemas) != 12 or unknown or malformed:
        for row_number, reason in malformed[:10]:
            print(f'  row {row_number}: {reason}')
        raise SystemExit('VALIDATION FAILED: the sample did not match the expected campaign/schema structure.')
    if rows_read != 25150 or data_records != 25150:
        raise SystemExit('VALIDATION WARNING: totals differ from README reference totals (25150 emails and alert rows).')
    print('VALIDATION PASSED: 18 campaigns, 12 schemas, and every data row matches its embedded header.')

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python tests/validate_sample.py "/path/to/Galaxsys alert.CSV"')
    main(sys.argv[1])
