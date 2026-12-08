/*
 * Galaxsys alert parser.
 * Parses Outlook mailbox exports by the Campaign Name and the TSV header embedded
 * after "Dear CasinoRisk,". It deliberately does not use the shared email Subject.
 * Browser global: GalaxsysParser. CommonJS export is enabled for Node.js tests.
 */
(function (root) {
  'use strict';

  const CAMPAIGNS = [
    'MultiplierAndWin Campaign',
    'Consecutive canceles Campaign',
    'Over Average Bet Edited Campaign',
    'Win Amount Campaign',
    'Consecutive Wins Campaign',
    'GGR By player Campaign',
    'Negative by Game Campaign',
    'Crush game alert Campaign',
    'Suspicious bet Amount Campaign',
    'Multiplier&Win Campaign',
    'Multiplier&Win_Slot Campaign',
    'Suspicious Players List Campaign',
    'CrownCoin_MultiplayerAndWin Campaign',
    'Multiplier&Win/Bingo Campaign',
    'Multiplier&Win_Crowncoins Campaign',
    'Bonus bets Campaign',
    'Multiplier&Win_And Slot Campaign',
    'Over Average Bet slot Campaign'
  ];

  const SCHEMAS = [
    ['Player Id', 'Partner Name', 'Multiplier', 'Win Amount', 'Bet Date (UTC)', 'Game Name', 'Round ID', 'Cycle ID'],
    ['Player Id', 'Partner Name', 'Number of Cancels', 'Bet Date (UTC)', 'Game Name'],
    ['Player Id', 'Partner Name', 'Bet Date (UTC)', 'Bet Count', 'Bet Amount', 'Avg Bet', 'Multiplier'],
    ['Player Id', 'Partner Name', 'Number of Wins', 'Bet Date (UTC)', 'Game Name'],
    ['Player ID', 'Partner', 'Negative GGR', 'Notification Time (UTC)'],
    ['Partner', 'Game', 'Negative GGR', 'From (UTC)', 'To (UTC)'],
    ['Player Id', 'Partner Name', 'Bet Amount', 'Win Amount', 'Player’s Cashout odd', 'Round Crash odd', 'Game Name', 'Bet Date (UTC)', 'Round ID', 'Cycle ID'],
    ['Player Id', 'Partner Name', 'Avg Bet Amount', 'Bet Amount', 'Cycle Id', 'Multiplier'],
    ['Player Id', 'Partner Name', 'Game Type', 'Bet Date (UTC)', 'Bet Count', 'Bet Amount', 'Avg Bet', 'Multiplier'],
    ['Player Id', 'Partner Name', 'Game Type', 'Avg Bet Amount', 'Bet Amount', 'Cycle Id', 'Multiplier'],
    ['Player Id', 'Partner Name', 'Bet Date (UTC)', 'Game Name'],
    ['Player Id', 'Partner Name', 'Bet Count', 'Win Amount', 'First Bet Date (UTC)', 'Last Bet Date (UTC)']
  ];

  const FIELD_MAP = {
    'player id': 'player_id',
    'partner name': 'partner_name',
    'partner': 'partner_name',
    'multiplier': 'multiplier',
    'win amount': 'win_amount',
    'bet date (utc)': 'bet_date_utc',
    'game name': 'game_name',
    'game': 'game_name',
    'round id': 'round_id',
    'cycle id': 'cycle_id',
    'number of cancels': 'cancel_streak_count',
    'bet count': 'bet_count',
    'bet amount': 'bet_amount',
    'avg bet': 'avg_bet_amount',
    'number of wins': 'win_streak_count',
    'player id': 'player_id',
    'negative ggr': 'negative_ggr',
    'notification time (utc)': 'notification_time_utc',
    'from (utc)': 'window_from_utc',
    'to (utc)': 'window_to_utc',
    'players cashout odd': 'cashout_odd',
    'round crash odd': 'round_crash_odd',
    'avg bet amount': 'avg_bet_amount',
    'game type': 'game_type',
    'first bet date (utc)': 'first_bet_date_utc',
    'last bet date (utc)': 'last_bet_date_utc'
  };

  const NUMBER_FIELDS = new Set([
    'multiplier', 'win_amount', 'cancel_streak_count', 'bet_count',
    'bet_amount', 'avg_bet_amount', 'win_streak_count', 'negative_ggr',
    'cashout_odd', 'round_crash_odd'
  ]);
  const DATE_FIELDS = new Set([
    'bet_date_utc', 'first_bet_date_utc', 'last_bet_date_utc',
    'window_from_utc', 'window_to_utc', 'notification_time_utc'
  ]);
  const CANONICAL_FIELDS = [
    'player_id', 'partner_name', 'game_name', 'game_type', 'round_id', 'cycle_id',
    'bet_count', 'win_streak_count', 'cancel_streak_count', 'bet_amount',
    'win_amount', 'avg_bet_amount', 'negative_ggr', 'multiplier', 'cashout_odd',
    'round_crash_odd', 'bet_date_utc', 'first_bet_date_utc', 'last_bet_date_utc',
    'window_from_utc', 'window_to_utc', 'notification_time_utc'
  ];

  function cleanHeader(value) {
    return String(value == null ? '' : value)
      .trim()
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ')
      .toLowerCase()
      .replace(/'/g, '')
      .trim();
  }

  function campaignSlug(value) {
    return String(value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  // The exports append one trailing TAB. Drop only that padding cell. If the
  // actual last data field is empty, it appears as two trailing tabs and is kept.
  function splitTsvLine(line, expectedCount) {
    const source = String(line);
    const fields = source.split('\t').map(value => String(value == null ? '' : value).trim());
    if (Number.isInteger(expectedCount)) {
      // Trim only surplus empty cells beyond the header width. An empty last
      // field that belongs to the schema is retained, even if the line ends in a tab.
      while (fields.length > expectedCount && fields[fields.length - 1] === '') fields.pop();
    } else if (/[\t][ \t]*$/.test(source) && fields.length && fields[fields.length - 1] === '') {
      fields.pop();
    }
    return fields;
  }

  function splitTsvHeader(line) {
    const fields = String(line).split('\t').map(value => String(value).trim());
    while (fields.length && fields[fields.length - 1] === '') fields.pop();
    return fields;
  }

  function stripTrackingUrl(line) {
    return String(line).replace(/^\s*<?https?:\/\/[^\s>]+>?[ \t]*/i, '');
  }

  function parseNumber(value) {
    const s = String(value == null ? '' : value).trim();
    if (!s) return null;
    // Galaxsys amounts use a dot decimal separator. Remove standard thousands separators.
    const normalized = s.replace(/,(?=\d{3}(?:\D|$))/g, '').replace(/\s/g, '');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  function toUtcIso(value) {
    const s = String(value == null ? '' : value).trim();
    if (!s) return null;
    let m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/.exec(s))) {
      const [, y, mo, d, h = '0', mi = '0', sec = '0', fraction = ''] = m;
      const ms = Number((fraction + '000').slice(0, 3));
      const date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec, ms));
      return isValidDateParts(date, +y, +mo, +d) ? date.toISOString() : null;
    }
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) {
      const [, mo, d, y, h = '0', mi = '0', sec = '0'] = m;
      const date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec));
      return isValidDateParts(date, +y, +mo, +d) ? date.toISOString() : null;
    }
    return null;
  }

  function isValidDateParts(date, year, month, day) {
    return Number.isFinite(date.getTime()) && date.getUTCFullYear() === year &&
      date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
  }

  function parseValue(field, value) {
    const s = String(value == null ? '' : value).trim();
    if (!s) return null;
    if (NUMBER_FIELDS.has(field)) return parseNumber(s);
    if (DATE_FIELDS.has(field)) return toUtcIso(s);
    // Player, Round and Cycle IDs are deliberately kept as strings. Cycle IDs in
    // this export exceed Number.MAX_SAFE_INTEGER and must not be rounded.
    return s;
  }

  function identifySchema(headers) {
    const normalized = headers.map(cleanHeader);
    const index = SCHEMAS.findIndex(schema =>
      schema.length === normalized.length && schema.every((header, i) => cleanHeader(header) === normalized[i])
    );
    return index < 0 ? null : index + 1;
  }

  function blankRecord() {
    return Object.fromEntries(CANONICAL_FIELDS.map(field => [field, null]));
  }

  function parseEmailBody(body, sourceRow) {
    const result = { records: [], errors: [], emailCampaign: null, schemaId: null };
    const fullText = String(body == null ? '' : body).replace(/\r\n?/g, '\n');
    // The tracking URL can be on its own line or immediately before the greeting
    // on the same line. Slice from the greeting substring, not only from a line match.
    const greetingOffset = fullText.toLowerCase().indexOf('dear casinorisk,');
    if (greetingOffset < 0) {
      result.errors.push('greeting_not_found');
      return result;
    }
    const text = fullText.slice(greetingOffset);
    const lines = text.split('\n');
    const greetingIndex = 0;

    const campaignLine = String(lines[greetingIndex + 1] || '').trim();
    const campaignMatch = /^There is a new alert for (.*?),\s*$/i.exec(campaignLine);
    if (!campaignMatch) {
      result.errors.push('campaign_line_not_found');
      return result;
    }
    const campaignRaw = campaignMatch[1].trim();
    result.emailCampaign = campaignRaw;

    const provider = String(lines[greetingIndex + 2] || '').trim();
    const headerLine = String(lines[greetingIndex + 3] || '');
    if (!headerLine.includes('\t')) {
      result.errors.push('tab_header_not_found');
      return result;
    }
    const headers = splitTsvHeader(headerLine);
    const schemaId = identifySchema(headers);
    result.schemaId = schemaId;
    if (!schemaId) {
      result.errors.push('unknown_schema');
      return result;
    }

    for (let lineIndex = greetingIndex + 4; lineIndex < lines.length; lineIndex++) {
      const originalLine = lines[lineIndex];
      if (!String(originalLine).trim()) break;
      const cleanedLine = stripTrackingUrl(originalLine);
      if (!cleanedLine.trim()) break;
      const values = splitTsvLine(cleanedLine, headers.length);
      if (values.length !== headers.length) {
        result.errors.push('column_count_mismatch');
        break;
      }

      const record = blankRecord();
      const rawFields = {};
      headers.forEach((header, i) => {
        const value = values[i] == null ? '' : values[i];
        rawFields[header] = value;
        const field = FIELD_MAP[cleanHeader(header)];
        if (field) record[field] = parseValue(field, value);
      });
      record.campaign_raw = campaignRaw;
      record.campaign_normalized = campaignSlug(campaignRaw);
      record.provider = provider || 'Galaxsys';
      record.schema_id = schemaId;
      record.schema_name = `Schema ${String(schemaId).padStart(2, '0')}`;
      record.source_email_row = Number.isFinite(+sourceRow) ? +sourceRow : null;
      record.source_body = text;
      record.raw_fields = rawFields;
      result.records.push(record);
    }

    if (!result.records.length && !result.errors.length) result.errors.push('email_without_data_rows');
    return result;
  }

  function findHeaderRow(rows) {
    const limit = Math.min(rows.length, 50);
    for (let i = 0; i < limit; i++) {
      const row = rows[i] || [];
      const normalized = row.map(cleanHeader);
      if (normalized.includes('body') && normalized.includes('subject')) return i;
    }
    for (let i = 0; i < limit; i++) {
      const row = rows[i] || [];
      if (row.some(value => cleanHeader(value) === 'body')) return i;
    }
    return -1;
  }

  function parseMatrix(rows) {
    const quality = {
      source_rows: 0,
      emails_with_greeting: 0,
      parsed_records: 0,
      emails_without_records: 0,
      emails_without_greeting: 0,
      malformed_emails: 0,
      unknown_campaign_emails: 0,
      unknown_schema_emails: 0,
      column_mismatch_emails: 0,
      records_with_unparsed_dates: 0,
      unrecognized_campaigns: []
    };
    const headerRow = findHeaderRow(rows || []);
    if (headerRow < 0) throw new Error('Could not find a header row containing Subject and Body columns.');

    const header = (rows[headerRow] || []).map(cleanHeader);
    let bodyIndex = header.indexOf('body');
    const subjectIndex = header.indexOf('subject');
    if (bodyIndex < 0) bodyIndex = 1;
    if (bodyIndex >= (rows[headerRow] || []).length) throw new Error('The Body column could not be located.');

    const knownCampaigns = new Set(CAMPAIGNS);
    const records = [];
    const campaignCounts = Object.create(null);
    const schemaCounts = Object.create(null);
    const source = rows.slice(headerRow + 1);

    source.forEach((row, index) => {
      if (!row || !row.some(cell => String(cell == null ? '' : cell).trim())) return;
      quality.source_rows++;
      const body = String(row[bodyIndex] == null ? '' : row[bodyIndex]);
      if (!body.trim()) {
        quality.emails_without_records++;
        return;
      }
      const parsed = parseEmailBody(body, headerRow + index + 2);
      if (parsed.errors.includes('greeting_not_found')) quality.emails_without_greeting++;
      if (parsed.errors.includes('unknown_schema')) quality.unknown_schema_emails++;
      if (parsed.errors.includes('column_count_mismatch')) quality.column_mismatch_emails++;
      if (parsed.errors.length) quality.malformed_emails++;
      if (parsed.emailCampaign) {
        quality.emails_with_greeting++;
        if (!knownCampaigns.has(parsed.emailCampaign)) {
          quality.unknown_campaign_emails++;
          if (!quality.unrecognized_campaigns.includes(parsed.emailCampaign)) quality.unrecognized_campaigns.push(parsed.emailCampaign);
        }
        campaignCounts[parsed.emailCampaign] = (campaignCounts[parsed.emailCampaign] || 0) + parsed.records.length;
      }
      if (parsed.schemaId != null && parsed.records.length) {
        schemaCounts[parsed.schemaId] = (schemaCounts[parsed.schemaId] || 0) + parsed.records.length;
      }
      parsed.records.forEach(record => {
        if (DATE_FIELDS.has('bet_date_utc') && record.bet_date_utc == null && record.raw_fields['Bet Date (UTC)']) quality.records_with_unparsed_dates++;
        records.push(record);
      });
      if (!parsed.records.length) quality.emails_without_records++;
    });

    quality.parsed_records = records.length;
    return {
      provider: 'Galaxsys',
      records,
      campaign_counts: campaignCounts,
      schema_counts: schemaCounts,
      quality,
      source_header: rows[headerRow] || [],
      subject_column_index: subjectIndex,
      body_column_index: bodyIndex
    };
  }

  const api = {
    CAMPAIGNS,
    SCHEMAS,
    CANONICAL_FIELDS,
    FIELD_MAP,
    NUMBER_FIELDS,
    DATE_FIELDS,
    cleanHeader,
    campaignSlug,
    splitTsvLine,
    splitTsvHeader,
    stripTrackingUrl,
    toUtcIso,
    identifySchema,
    parseEmailBody,
    parseMatrix
  };

  root.GalaxsysParser = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
