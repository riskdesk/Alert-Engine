const test = require('node:test');
const assert = require('node:assert/strict');
const CentrivoParser = require('../js/centrivo/parser.js');

const headers = ['Subject', 'Body', 'From: (Name)', 'To: (Name)'];
const rows = [
  ['Provider GGR Limit by Player',
    'The GGR of the following player has reached -13,968.00 EUR for Pragmatic provider. Player ID: 15607258 Partner: Azar777',
    'Digitain', 'Risk Team'],
  ['Provider GGR Limit by Player',
    'GGR Per Player: The GGR of the following user has reached -21,341.00 EUR for Fizzy Bubbly provider. Username - Selcuk-52, ID - 8806191, Partner - GrandPashaBet',
    'Digitain', 'Risk Team'],
  ['Provider GGR Limit by Player',
    'The GGR limit of 31156912 player account has reached -6,404.00 EUR for the Netent_EVSH provider. UserName - tdurukan Partner - martislot-acilsite',
    'Digitain', 'Risk Team'],
  ['Provider Total GGR Limit',
    'Provider Total GGR Partner Name: cenabet-cenabet Provider Name: Pragmatic Total GGR: -16,895 EUR',
    'Digitain', 'Risk Team'],
  ['Provider Total GGR Limit',
    'The GGR limit of GrandPashaBet partner has reached -17,515 EUR for the Fizzy Bubbly provider.',
    'Digitain', 'Risk Team'],
  ['Deposit Comparing Tool',
    'An unusual deposit activity has been detected for Players\r\nPlayerId: 230105 PartnerId: 1210 - Daily Total Deposit Amount: 7150 Condition: Second Check.\r\nPlayerId: 101353734 PartnerId: 2 - Daily Total Deposit Amount: 1198000 Condition: Second Check.',
    'Digitain', 'Risk Team'],
  ['Balance Adjustment Notification',
    'An unusual balance adjustment has been detected for the following player: Rule Name: Balance Adjustment_Single_debit Player ID: 10963145, username (Vasiyetname) Adjustment Type: SingleTransaction Amount: 98,113.40 USD Balance Type: ClientUnUsedBalance Operation Type: DebitCorrectionOnClient Calculation Mode: Debit Brand: GrandPashaBet',
    'Digitain', 'Risk Team'],
  ['Balance Adjustment Notification',
    'An unusual balance adjustment has been detected for Player 171891 (Cetka). A SingleTransaction adjustment of 223.44 USD has been recorded on a ClientUsedBalance wallet, via DebitCorrectionOnClient, which exceeds the configured threshold of 100.00 USD.\r\n\r\nCalculation mode: Debit\r\n\r\nRule: Balance Adjustment_Single_debit\r\n\r\nBrand: Xlivebet\r\n\r\nCreated By: Vache Khudaverdyan',
    'Digitain', 'Risk Team'],
  ['Jackpot Win Notification',
    'Please be informed that a jackpot win has been recorded. The details of the win are provided below. Rule: Jackpot Player ID: 11165097 Username (Cnrclk22) Provider Name: Amusnet Win Amount: 32,362.42 USD Round ID: 917141671352073052_1 Date: 2026-12-05 19:53:49 +00:00 Brand: GrandPashaBet',
    'Digitain', 'Risk Team'],
  ['Jackpot Win Notification',
    'A jackpot win alert has been triggered for Player 200394 (monikotin). The player has won 4,733.74 USD on Amusnet during Round 907739412442415294 at 2026-11-09 21:12:42 +00:00, which meets or exceeds the configured threshold of 500.00 USD.\r\n\r\nRule: Jackpot Amusnet\r\n\r\nBrand: Xlivebet\r\n\r\nCreated By: Vache Khudaverdyan',
    'Digitain', 'Risk Team'],
  ['Unknown Alert Subject',
    'New alert layout with no fields the parser recognises.',
    'Digitain', 'Risk Team']
];

test('parses the five Centrivo alert families and expands multi-player deposit emails', () => {
  const parsed = CentrivoParser.parseMatrix([headers, ...rows]);
  assert.equal(parsed.quality.source_emails, 11);
  assert.equal(parsed.records.length, 12); // two deposit player blocks plus the retained partial alert
  assert.equal(parsed.records.filter(record => record.parse_status === 'parsed').length, 11);
  assert.equal(parsed.records.filter(record => record.alert_type === 'Deposit Comparing Tool').length, 2);
});

test('extracts GGR, provider, partner, player and username variants', () => {
  const parsed = CentrivoParser.parseMatrix([headers, ...rows]);
  const playerGgr = parsed.records.filter(record => record.alert_type === 'Provider GGR Limit by Player');
  assert.equal(playerGgr[0].player_id, '15607258');
  assert.equal(playerGgr[0].ggr_amount, -13968);
  assert.equal(playerGgr[1].username, 'Selcuk-52');
  assert.equal(playerGgr[1].player_id, '8806191');
  assert.equal(playerGgr[2].provider, 'Netent_EVSH');
  assert.equal(playerGgr[2].partner_name, 'martislot-acilsite');
  const providerGgr = parsed.records.filter(record => record.alert_type === 'Provider Total GGR Limit');
  assert.equal(providerGgr[0].partner_name, 'cenabet-cenabet');
  assert.equal(providerGgr[1].provider, 'Fizzy Bubbly');
});

test('extracts deposit, balance adjustment and jackpot details without inferring missing dates', () => {
  const parsed = CentrivoParser.parseMatrix([headers, ...rows]);
  const deposit = parsed.records.filter(record => record.alert_type === 'Deposit Comparing Tool');
  assert.deepEqual(deposit.map(record => record.player_id), ['230105', '101353734']);
  assert.equal(deposit[0].partner_id, '1210');
  assert.equal(deposit[0].deposit_amount, 7150);
  assert.equal(deposit[0].currency, '');

  const balance = parsed.records.filter(record => record.alert_type === 'Balance Adjustment Notification');
  assert.equal(balance[0].adjustment_amount, 98113.4);
  assert.equal(balance[0].balance_type, 'ClientUnUsedBalance');
  assert.equal(balance[1].adjustment_threshold, 100);
  assert.equal(balance[1].created_by, 'Vache Khudaverdyan');

  const jackpot = parsed.records.filter(record => record.alert_type === 'Jackpot Win Notification');
  assert.equal(jackpot[0].win_amount, 32362.42);
  assert.equal(jackpot[0].round_id, '917141671352073052_1');
  assert.equal(jackpot[1].event_date_utc, '2026-11-09T21:12:42.000Z');
  assert.equal(parsed.quality.dated_records, 2);
  assert.equal(parsed.quality.undated_records, 10);
});

test('retains incomplete bodies and marks repeated content without deleting distinct emails', () => {
  const sameBodyDifferentMetadata = [...rows[0]];
  sameBodyDifferentMetadata[2] = 'Digiain';
  const exactDuplicate = [...rows[0]];
  const parsed = CentrivoParser.parseMatrix([headers, ...rows, sameBodyDifferentMetadata, exactDuplicate]);
  const matching = parsed.records.filter(record => record.source_subject === rows[0][0] &&
    record.source_body === rows[0][1]);
  assert.equal(parsed.quality.duplicate_rows_removed, 1);
  assert.equal(matching.length, 2);
  assert.ok(matching.every(record => record.duplicate_content));
  const unknown = parsed.records.find(record => record.alert_type === 'Unknown Alert Subject');
  assert.equal(unknown.parse_status, 'partial');
  assert.ok(unknown.source_body.includes('New alert layout'));
});

test('async parser returns the same number of events as the synchronous parser', async () => {
  const matrix = [headers, ...rows];
  const sync = CentrivoParser.parseMatrix(matrix);
  const asyncParsed = await CentrivoParser.parseMatrixAsync(matrix, { chunkSize: 2 });
  assert.equal(asyncParsed.records.length, sync.records.length);
});
