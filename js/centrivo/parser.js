/*
 * Centrivo alert parser.
 * The Outlook CSV is the source of truth: Subject classifies five alert families,
 * while Body contains provider/partner/player/amount details. Some deposit emails
 * contain several PlayerId blocks, so those are expanded into separate event rows.
 * Browser global: CentrivoParser. CommonJS export is available for tests.
 */
(function (root) {
  'use strict';

  const SUBJECTS = {
    playerGgr: 'Provider GGR Limit by Player',
    providerGgr: 'Provider Total GGR Limit',
    deposits: 'Deposit Comparing Tool',
    balance: 'Balance Adjustment Notification',
    jackpot: 'Jackpot Win Notification'
  };

  const LABELS = {
    alert_type: 'Alert Type',
    source_row: 'Source Email Row',
    player_id: 'Player ID',
    username: 'Username',
    partner_name: 'Partner',
    partner_id: 'Partner ID',
    brand: 'Brand',
    provider: 'Provider',
    currency: 'Currency',
    ggr_amount: 'GGR Amount',
    provider_ggr_amount: 'Provider Total GGR',
    deposit_amount: 'Daily Total Deposit Amount',
    adjustment_amount: 'Adjustment Amount',
    adjustment_threshold: 'Configured Threshold',
    win_amount: 'Win Amount',
    amount: 'Alert Amount',
    condition: 'Condition',
    adjustment_type: 'Adjustment Type',
    balance_type: 'Balance Type',
    operation_type: 'Operation Type',
    calculation_mode: 'Calculation Mode',
    rule_name: 'Rule',
    round_id: 'Round ID',
    event_date_utc: 'Event Date (UTC)',
    created_by: 'Created By',
    parse_status: 'Parse Status'
  };

  function text(value) {
    return String(value == null ? '' : value).trim();
  }
  function cleanBody(value) {
    let body = String(value == null ? '' : value).replace(/^\uFEFF/, '');
    body = body.replace(/^\s*<https?:\/\/[^>]*>\s*/i, '');
    body = body.trim();
    // Some Centrivo messages are wrapped in literal quote characters inside Body.
    if (body.length >= 2 && body[0] === '"' && body[body.length - 1] === '"') {
      body = body.slice(1, -1).trim();
    }
    return body;
  }
  function headerKey(value) {
    return text(value).toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  function numberValue(value) {
    if (value == null || value === '') return null;
    const normalized = String(value).replace(/[,\s]/g, '').replace(/[^\d.+-]/g, '');
    if (!normalized || !/[0-9]/.test(normalized)) return null;
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }
  function parseEventDate(value) {
    const v = text(value);
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  function valueAfter(label, body) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp('(?:^|\\b)' + escaped + '\\s*:\\s*([^\\r\\n]+)', 'i').exec(body);
    return match ? text(match[1]).replace(/[.\s]+$/, '') : '';
  }
  function classify(subject, body) {
    const s = text(subject).toLowerCase();
    if (s.includes('provider ggr limit by player') || /ggr per player|ggr limit of \d+ player account|ggr of the following player/i.test(body)) {
      return SUBJECTS.playerGgr;
    }
    if (s.includes('provider total ggr limit') || /provider total ggr partner name|ggr limit of .*? partner has reached/i.test(body)) {
      return SUBJECTS.providerGgr;
    }
    if (s.includes('deposit comparing tool') || /unusual deposit activity|playerid\s*:/i.test(body)) {
      return SUBJECTS.deposits;
    }
    if (s.includes('balance adjustment notification') || /unusual balance adjustment/i.test(body)) {
      return SUBJECTS.balance;
    }
    if (s.includes('jackpot win notification') || /jackpot win|jackpot win alert has been triggered/i.test(body)) {
      return SUBJECTS.jackpot;
    }
    return text(subject) || 'Unclassified';
  }
  function baseRecord(type, source, sourceBody) {
    return {
      alert_type: type,
      source_row: source.source_row,
      source_subject: source.source_subject,
      source_body: sourceBody,
      source_from_name: source.source_from_name,
      source_to_name: source.source_to_name,
      source_fields: source.source_fields,
      duplicate_content: false,
      player_id: '',
      username: '',
      partner_name: '',
      partner_id: '',
      brand: '',
      provider: '',
      currency: '',
      ggr_amount: null,
      provider_ggr_amount: null,
      deposit_amount: null,
      adjustment_amount: null,
      adjustment_threshold: null,
      win_amount: null,
      amount: null,
      condition: '',
      adjustment_type: '',
      balance_type: '',
      operation_type: '',
      calculation_mode: '',
      rule_name: '',
      round_id: '',
      event_date_utc: null,
      created_by: '',
      parse_status: 'partial'
    };
  }

  function parsePlayerGgr(body, source) {
    let m = /The GGR of the following player has reached\s+(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)\s+for\s+(.+?)\s+provider\.\s*Player ID:\s*([^\s,]+)\s+Partner:\s*(.+)$/i.exec(body);
    if (m) {
      const r = baseRecord(SUBJECTS.playerGgr, source, source.source_body);
      Object.assign(r, { ggr_amount: numberValue(m[1]), amount: numberValue(m[1]), currency: m[2].toUpperCase(),
        provider: text(m[3]), player_id: text(m[4]), partner_name: text(m[5]), parse_status: 'parsed' });
      return r;
    }
    m = /GGR Per Player:\s*The GGR of the following user has reached\s+(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)\s+for\s+(.+?)\s+provider\.\s*Username\s*-\s*(.*?),\s*ID\s*-\s*([^,]+),\s*Partner\s*-\s*(.+)$/i.exec(body);
    if (m) {
      const r = baseRecord(SUBJECTS.playerGgr, source, source.source_body);
      Object.assign(r, { ggr_amount: numberValue(m[1]), amount: numberValue(m[1]), currency: m[2].toUpperCase(),
        provider: text(m[3]), username: text(m[4]), player_id: text(m[5]), partner_name: text(m[6]), parse_status: 'parsed' });
      return r;
    }
    m = /The GGR limit of\s*(\d+)\s*player account has reached\s+(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)\s+for the\s+(.+?)\s+provider\.\s*UserName\s*-\s*(.*?)\s+Partner\s*-\s*(.+)$/i.exec(body);
    if (m) {
      const r = baseRecord(SUBJECTS.playerGgr, source, source.source_body);
      Object.assign(r, { player_id: text(m[1]), ggr_amount: numberValue(m[2]), amount: numberValue(m[2]),
        currency: m[3].toUpperCase(), provider: text(m[4]), username: text(m[5]),
        partner_name: text(m[6]), parse_status: 'parsed' });
      return r;
    }
    // Fallback extraction retains the source row as an inspectable event.
    const r = baseRecord(SUBJECTS.playerGgr, source, source.source_body);
    const amount = /has reached\s+(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)/i.exec(body);
    const id = /(?:Player ID:\s*|ID\s*-\s*|GGR limit of\s*)(\d+)/i.exec(body);
    const provider = /for (?:the )?(.+?) provider/i.exec(body);
    r.player_id = id ? id[1] : '';
    r.provider = provider ? text(provider[1]) : '';
    r.ggr_amount = amount ? numberValue(amount[1]) : null;
    r.amount = r.ggr_amount;
    r.currency = amount ? amount[2].toUpperCase() : '';
    r.partner_name = valueAfter('Partner', body);
    r.username = valueAfter('Username', body).replace(/^-/, '').replace(/^\(|\)$/g, '');
    return r;
  }

  function parseProviderGgr(body, source) {
    let m = /Provider Total GGR Partner Name:\s*(.*?)\s+Provider Name:\s*(.*?)\s+Total GGR:\s*(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)\s*$/i.exec(body);
    if (m) {
      const r = baseRecord(SUBJECTS.providerGgr, source, source.source_body);
      Object.assign(r, { partner_name: text(m[1]), provider: text(m[2]),
        provider_ggr_amount: numberValue(m[3]), amount: numberValue(m[3]),
        currency: m[4].toUpperCase(), parse_status: 'parsed' });
      return r;
    }
    m = /The GGR limit of\s*(.*?)\s*partner has reached\s+(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)\s+for the\s+(.+?)\s+provider\.?/i.exec(body);
    if (m) {
      const r = baseRecord(SUBJECTS.providerGgr, source, source.source_body);
      Object.assign(r, { partner_name: text(m[1]), provider_ggr_amount: numberValue(m[2]),
        amount: numberValue(m[2]), currency: m[3].toUpperCase(), provider: text(m[4]), parse_status: 'parsed' });
      return r;
    }
    const r = baseRecord(SUBJECTS.providerGgr, source, source.source_body);
    const amount = /has reached\s+(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)/i.exec(body) ||
      /Total GGR:\s*(-?[\d,]+(?:\.\d+)?)\s*(EUR|AMD|USD)/i.exec(body);
    r.partner_name = valueAfter('Partner Name', body) || valueAfter('partner', body);
    r.provider = valueAfter('Provider Name', body) || ((/for the\s+(.+?)\s+provider/i.exec(body) || [])[1] || '');
    r.provider_ggr_amount = amount ? numberValue(amount[1]) : null;
    r.amount = r.provider_ggr_amount;
    r.currency = amount ? amount[2].toUpperCase() : '';
    return r;
  }

  function parseDeposits(body, source) {
    const records = [];
    const pattern = /PlayerId\s*:\s*(\d+)\s+PartnerId\s*:\s*(\d+)\s*-\s*Daily Total Deposit Amount\s*:\s*([+-]?[\d,.]+)\s+Condition\s*:\s*([^\r\n]+)/gi;
    let match;
    while ((match = pattern.exec(body)) !== null) {
      const r = baseRecord(SUBJECTS.deposits, source, source.source_body);
      const condition = text(match[4]).replace(/[.\s]+$/, '');
      Object.assign(r, { player_id: text(match[1]), partner_id: text(match[2]),
        deposit_amount: numberValue(match[3]), amount: numberValue(match[3]),
        condition, parse_status: 'parsed' });
      records.push(r);
    }
    if (!records.length) {
      const r = baseRecord(SUBJECTS.deposits, source, source.source_body);
      r.player_id = valueAfter('PlayerId', body);
      r.partner_id = valueAfter('PartnerId', body);
      const amount = /Daily Total Deposit Amount\s*:\s*([+-]?[\d,.]+)/i.exec(body);
      r.deposit_amount = amount ? numberValue(amount[1]) : null;
      r.amount = r.deposit_amount;
      r.condition = valueAfter('Condition', body);
      return [r];
    }
    return records;
  }

  function parseBalance(body, source) {
    const r = baseRecord(SUBJECTS.balance, source, source.source_body);
    let m = /Rule Name:\s*(.*?)\s+Player ID:\s*(\d+)\s*,?\s*username\s*\((.*?)\)\s+Adjustment Type:\s*(.*?)\s+Amount:\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)\s+Balance Type:\s*(.*?)\s+Operation Type:\s*(.*?)\s+Calculation Mode:\s*(.*?)\s+Brand:\s*(.+)$/i.exec(body);
    if (m) {
      Object.assign(r, { rule_name: text(m[1]), player_id: text(m[2]), username: text(m[3]),
        adjustment_type: text(m[4]), adjustment_amount: numberValue(m[5]),
        amount: numberValue(m[5]), currency: m[6].toUpperCase(), balance_type: text(m[7]),
        operation_type: text(m[8]), calculation_mode: text(m[9]), brand: text(m[10]),
        parse_status: 'parsed' });
      return r;
    }
    // Newer narrative format includes the configured threshold and Created By.
    m = /Player\s+(\d+)\s+\((.*?)\)\.\s*A\s*(SingleTransaction|PeriodTotal)\s+adjustment of\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)\s+has been recorded on a\s*(.*?)\s+wallet,\s*via\s*(.*?),\s*which[\s\S]*?threshold of\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)/i.exec(body);
    if (m) {
      Object.assign(r, { player_id: text(m[1]), username: text(m[2]), adjustment_type: text(m[3]),
        adjustment_amount: numberValue(m[4]), amount: numberValue(m[4]), currency: m[5].toUpperCase(),
        balance_type: text(m[6]), operation_type: text(m[7]), adjustment_threshold: numberValue(m[8]),
        parse_status: 'parsed' });
    } else {
      const player = /Player(?: ID)?\s*:?\s*(\d+)\s*(?:\(([^)]*)\))?/i.exec(body);
      const amount = /adjustment of\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)|Amount:\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)/i.exec(body);
      r.player_id = player ? player[1] : '';
      r.username = player ? text(player[2]) : '';
      if (amount) {
        r.adjustment_amount = numberValue(amount[1] || amount[3]);
        r.amount = r.adjustment_amount;
        r.currency = (amount[2] || amount[4] || '').toUpperCase();
      }
      r.adjustment_type = valueAfter('Adjustment Type', body) || ((/A\s*(SingleTransaction|PeriodTotal)\s+adjustment/i.exec(body) || [])[1] || '');
      r.rule_name = valueAfter('Rule Name', body) || valueAfter('Rule', body);
      r.brand = valueAfter('Brand', body);
    }
    r.calculation_mode = valueAfter('Calculation Mode', body) || valueAfter('Calculation mode', body);
    r.rule_name = r.rule_name || valueAfter('Rule Name', body) || valueAfter('Rule', body);
    r.brand = r.brand || valueAfter('Brand', body);
    r.created_by = valueAfter('Created By', body);
    const threshold = /threshold of\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)/i.exec(body);
    if (threshold) r.adjustment_threshold = numberValue(threshold[1]);
    if (r.currency && r.player_id && r.adjustment_amount != null) r.parse_status = 'parsed';
    return r;
  }

  function parseJackpot(body, source) {
    const r = baseRecord(SUBJECTS.jackpot, source, source.source_body);
    let m = /Rule:\s*(.*?)\s+Player ID:\s*(\d+)\s+Username\s*\((.*?)\)\s+Provider Name:\s*(.*?)\s+Win Amount:\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)\s+Round ID:\s*(.*?)\s+Date:\s*(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}\s*[+-]\d{2}:\d{2})\s+Brand:\s*(.+)$/i.exec(body);
    if (m) {
      Object.assign(r, { rule_name: text(m[1]), player_id: text(m[2]), username: text(m[3]),
        provider: text(m[4]), win_amount: numberValue(m[5]), amount: numberValue(m[5]),
        currency: m[6].toUpperCase(), round_id: text(m[7]), event_date_utc: parseEventDate(m[8]),
        brand: text(m[9]), parse_status: 'parsed' });
      return r;
    }
    m = /Player\s+(\d+)\s+\((.*?)\)\.\s*The player has won\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)\s+on\s+(.+?)\s+during Round\s+([^\s]+)\s+at\s+(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}\s*[+-]\d{2}:\d{2})[\s\S]*?threshold of\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)/i.exec(body);
    if (m) {
      Object.assign(r, { player_id: text(m[1]), username: text(m[2]), win_amount: numberValue(m[3]),
        amount: numberValue(m[3]), currency: m[4].toUpperCase(), provider: text(m[5]),
        round_id: text(m[6]), event_date_utc: parseEventDate(m[7]), adjustment_threshold: numberValue(m[8]),
        rule_name: valueAfter('Rule', body), brand: valueAfter('Brand', body), created_by: valueAfter('Created By', body),
        parse_status: 'parsed' });
      return r;
    }
    const id = /Player ID:\s*(\d+)|Player\s+(\d+)/i.exec(body);
    const amount = /Win Amount:\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)|won\s*([+-]?[\d,]+(?:\.\d+)?)\s*(USD|EUR|AMD)/i.exec(body);
    const date = /(?:Date:\s*|at\s+)(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}\s*[+-]\d{2}:\d{2})/i.exec(body);
    r.player_id = id ? (id[1] || id[2]) : '';
    r.win_amount = amount ? numberValue(amount[1] || amount[3]) : null;
    r.amount = r.win_amount;
    r.currency = amount ? (amount[2] || amount[4]).toUpperCase() : '';
    r.event_date_utc = date ? parseEventDate(date[1]) : null;
    r.provider = valueAfter('Provider Name', body) || ((/on\s+(.+?)\s+during Round/i.exec(body) || [])[1] || '');
    r.brand = valueAfter('Brand', body);
    r.round_id = valueAfter('Round ID', body);
    return r;
  }

  function sourceFromRow(headers, row, rowNumber) {
    const fields = {};
    headers.forEach((header, index) => { fields[text(header) || `Column ${index + 1}`] = row[index] == null ? '' : String(row[index]); });
    const get = (...keys) => {
      for (const key of keys) {
        const index = headers.findIndex(header => headerKey(header) === key);
        if (index >= 0) return text(row[index]);
      }
      return '';
    };
    return {
      source_row: rowNumber,
      source_subject: get('subject'),
      source_body: get('body'),
      source_from_name: get('fromname'),
      source_to_name: get('toname'),
      source_fields: fields
    };
  }

  function createContext(matrix) {
    if (!Array.isArray(matrix) || !matrix.length) throw new Error('The selected sheet is empty.');
    const maxScan = Math.min(matrix.length, 60);
    let headerIndex = -1;
    for (let i = 0; i < maxScan; i++) {
      const keys = (matrix[i] || []).map(headerKey);
      if (keys.includes('subject') && keys.includes('body')) { headerIndex = i; break; }
    }
    if (headerIndex < 0) throw new Error('Could not find a header row containing both Subject and Body columns.');
    const headers = (matrix[headerIndex] || []).map(value => text(value));
    const keys = headers.map(headerKey);
    const subjectIndex = keys.indexOf('subject');
    const bodyIndex = keys.indexOf('body');
    const ctx = {
      headers, headerIndex, rows: matrix.slice(headerIndex + 1),
      records: [], seenRows: new Set(), signatures: new Map(),
      quality: {
        source_rows: 0, source_emails: 0, parsed_alert_records: 0,
        partial_records: 0, dated_records: 0, undated_records: 0,
        duplicate_rows_removed: 0, possible_duplicate_content_rows: 0,
        repeated_subject_body_groups: 0, multi_player_emails: 0,
        blank_body_rows: 0, unclassified_emails: 0
      },
      subjectIndex, bodyIndex, processed: 0
    };
    return ctx;
  }

  function consumeRow(ctx, row, matrixIndex) {
    if (!row || !row.some(cell => text(cell) !== '')) return;
    ctx.quality.source_rows++;
    const source = sourceFromRow(ctx.headers, row, ctx.headerIndex + 2 + matrixIndex);
    const subject = source.source_subject;
    const rawBody = source.source_body;
    if (!text(rawBody)) { ctx.quality.blank_body_rows++; return; }

    const duplicateKey = JSON.stringify(row.map(cell => String(cell == null ? '' : cell)));
    if (ctx.seenRows.has(duplicateKey)) {
      ctx.quality.duplicate_rows_removed++;
      return;
    }
    ctx.seenRows.add(duplicateKey);

    ctx.quality.source_emails++;
    const body = cleanBody(rawBody);
    const type = classify(subject, body);
    const signature = `${type}\u0001${body}`;
    ctx.signatures.set(signature, (ctx.signatures.get(signature) || 0) + 1);

    let events = [];
    if (type === SUBJECTS.playerGgr) events = [parsePlayerGgr(body, source)];
    else if (type === SUBJECTS.providerGgr) events = [parseProviderGgr(body, source)];
    else if (type === SUBJECTS.deposits) events = parseDeposits(body, source);
    else if (type === SUBJECTS.balance) events = [parseBalance(body, source)];
    else if (type === SUBJECTS.jackpot) events = [parseJackpot(body, source)];
    else {
      const fallback = baseRecord(type, source, rawBody);
      events = [fallback];
      ctx.quality.unclassified_emails++;
    }

    if (events.length > 1) ctx.quality.multi_player_emails++;
    for (const event of events) {
      event._signature = signature;
      ctx.records.push(event);
      if (event.parse_status !== 'parsed') ctx.quality.partial_records++;
      if (event.event_date_utc) ctx.quality.dated_records++;
      else ctx.quality.undated_records++;
    }
  }

  function finish(ctx) {
    for (const count of ctx.signatures.values()) {
      if (count > 1) {
        ctx.quality.repeated_subject_body_groups++;
        ctx.quality.possible_duplicate_content_rows += count;
      }
    }
    for (const record of ctx.records) {
      record.duplicate_content = (ctx.signatures.get(record._signature) || 0) > 1;
      delete record._signature;
    }
    ctx.quality.parsed_alert_records = ctx.records.length;
    ctx.quality.subject_counts = Object.fromEntries(
      Object.values(SUBJECTS).map(subject => [subject, ctx.records.filter(record => record.alert_type === subject).length])
    );
    return {
      records: ctx.records,
      headers: ctx.headers,
      header_index: ctx.headerIndex,
      quality: ctx.quality,
      alert_types: [...new Set(ctx.records.map(record => record.alert_type))]
    };
  }

  function parseMatrix(matrix) {
    const ctx = createContext(matrix);
    ctx.rows.forEach((row, index) => consumeRow(ctx, row, index));
    return finish(ctx);
  }

  async function parseMatrixAsync(matrix, options = {}) {
    const ctx = createContext(matrix);
    const chunkSize = Math.max(100, Number(options.chunkSize) || 400);
    for (let start = 0; start < ctx.rows.length; start += chunkSize) {
      const end = Math.min(ctx.rows.length, start + chunkSize);
      for (let index = start; index < end; index++) consumeRow(ctx, ctx.rows[index], index);
      options.onProgress?.(end, ctx.rows.length);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    return finish(ctx);
  }

  const api = { SUBJECTS, LABELS, cleanBody, numberValue, classify, parseMatrix, parseMatrixAsync };
  root.CentrivoParser = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
