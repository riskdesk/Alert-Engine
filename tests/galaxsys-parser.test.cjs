const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../js/galaxsys/parser.js');

function body(campaign, header, dataLines, provider = 'Galaxsys ') {
  return ['Dear CasinoRisk,', `There is a new alert for ${campaign},`, provider, header, ...dataLines, ''].join('\n');
}

test('uses the campaign line rather than the shared email subject', () => {
  const matrix = [
    ['Subject', 'Body'],
    ['New Gaming Alert', body('Consecutive Wins Campaign',
      'Player Id\tPartner Name\tNumber of Wins\tBet Date (UTC)\t Game Name\t',
      ['83d6f03a-c051-487d-a337-dd525bc839d3_EUR\tUplatform - 1xBet\t25\t11/03/2025 12:31:14\tHiLo\t'])],
    ['New Gaming Alert', body('GGR By player Campaign',
      'Player ID\tPartner\tNegative GGR\tNotification Time (UTC)\t',
      ['10857099\tBetify\t-4681.00\t2026-08-10 11:15\t'])]
  ];
  const result = parser.parseMatrix(matrix);
  assert.equal(result.records.length, 2);
  assert.equal(result.records[0].campaign_raw, 'Consecutive Wins Campaign');
  assert.equal(result.records[1].campaign_raw, 'GGR By player Campaign');
  assert.equal(result.records[1].negative_ggr, -4681);
  assert.equal(result.records[0].player_id, '83d6f03a-c051-487d-a337-dd525bc839d3_EUR');
});

test('removes a tracking URL and preserves an empty final schema field', () => {
  const result = parser.parseEmailBody(body('Consecutive Wins Campaign',
    'Player Id\tPartner Name\tNumber of Wins\tBet Date (UTC)\t Game Name\t',
    [' <https://r.digism3.com/tr/op/example> 8014485\tRaza\t23\t10/22/2026 12:36:45\t\t']), 12);
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].player_id, '8014485');
  assert.equal(result.records[0].game_name, null);
  assert.equal(result.records[0].bet_date_utc, '2026-10-22T12:36:45.000Z');
  assert.equal(result.errors.length, 0);
});

test('finds the greeting when the tracking URL and greeting share the same line', () => {
  const source = ' <https://r.digism3.com/tr/op/example> Dear CasinoRisk,\n' +
    'There is a new alert for Suspicious Players List Campaign,\nGalaxsys \n' +
    'Player Id\tPartner Name\tBet Date (UTC)\t Game Name\t\n' +
    '705571\tTotogaming\t11/01/2025 00:08:51\tRocket\t\n';
  const result = parser.parseEmailBody(source, 21);
  assert.equal(result.records.length, 1);
  assert.equal(result.emailCampaign, 'Suspicious Players List Campaign');
  assert.equal(result.records[0].game_name, 'Rocket');
});

test('accepts multiple data rows beneath a single embedded header', () => {
  const result = parser.parseEmailBody(body('Consecutive canceles Campaign',
    'Player Id\tPartner Name\tNumber of Cancels\tBet Date (UTC)\tGame Name\t',
    [
      '3515827\tTakbet\t50\t10/27/2025 22:19:07\tMaestro\t',
      '3515828\tTakbet\t51\t10/27/2025 22:20:07\tCrash\t'
    ]), 5);
  assert.equal(result.records.length, 2);
  assert.deepEqual(result.records.map(row => row.cancel_streak_count), [50, 51]);
});

test('preserves 64-bit cycle IDs as exact text', () => {
  const cycleId = '1985280948066373632';
  const result = parser.parseEmailBody(body('MultiplierAndWin Campaign',
    'Player Id\tPartner Name\tMultiplier\tWin Amount\tBet Date (UTC)\tGame Name\tRound ID\tCycle ID\t',
    [`908292\tDASH\t8000\t90.373\t11/03/2025 09:40:37\tBingoStar\t106036217\t${cycleId}\t`]), 8);
  assert.equal(result.schemaId, 1);
  assert.equal(result.records[0].cycle_id, cycleId);
  assert.equal(result.records[0].win_amount, 90.373);
});

test('maps curly-apostrophe crash-game header and negative GGR window schema', () => {
  const crashHeader = 'Player Id\tPartner Name\tBet Amount\tWin Amount\tPlayer’s Cashout odd\tRound Crash odd\tGame Name\tBet Date (UTC)\tRound ID\tCycle ID\t';
  assert.equal(parser.identifySchema(parser.splitTsvHeader(crashHeader)), 7);
  const negativeHeader = 'Partner\tGame\tNegative GGR\tFrom (UTC)\tTo (UTC)\t';
  assert.equal(parser.identifySchema(parser.splitTsvHeader(negativeHeader)), 6);
  const result = parser.parseEmailBody(body('Crush game alert Campaign', crashHeader,
    ['683001\tTotogaming\t115.63826903960\t233.58930346000\t2.020\t2.03000\tRocket\t11/03/2025 06:23:21\t124752546\t9382078843\t']), 10);
  assert.equal(result.records[0].cashout_odd, 2.02);
  assert.equal(result.records[0].round_crash_odd, 2.03);
});

test('normalizes the documented UTC timestamp formats', () => {
  assert.equal(parser.toUtcIso('10/22/2026 12:36:45'), '2026-10-22T12:36:45.000Z');
  assert.equal(parser.toUtcIso('2026-08-10 11:15'), '2026-08-10T11:15:00.000Z');
  assert.equal(parser.toUtcIso('not a date'), null);
});

test('exposes all 18 campaign options and 12 schemas', () => {
  assert.equal(parser.CAMPAIGNS.length, 18);
  assert.equal(parser.SCHEMAS.length, 12);
});
