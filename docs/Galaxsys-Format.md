# Galaxsys alert format reference

The ingestion logic follows the supplied Galaxsys Alert CSV specification.

## Body layout

Starting at `Dear CasinoRisk,`, the expected sequence is:

1. `Dear CasinoRisk,`
2. `There is a new alert for <CAMPAIGN_NAME>,`
3. `Galaxsys`
4. A tab-separated column header
5. One or more tab-separated data rows, optionally prefixed by a tracking URL
6. Optional footer / tracking content

The parser discards all content before the greeting, removes tracking URLs, trims field whitespace, and stops at a blank line or a row whose cell count does not match the embedded header.

## Campaign names

The parser recognizes these exact source values:

- MultiplierAndWin Campaign
- Consecutive canceles Campaign
- Over Average Bet Edited Campaign
- Win Amount Campaign
- Consecutive Wins Campaign
- GGR By player Campaign
- Negative by Game Campaign
- Crush game alert Campaign
- Suspicious bet Amount Campaign
- Multiplier&Win Campaign
- Multiplier&Win_Slot Campaign
- Suspicious Players List Campaign
- CrownCoin_MultiplayerAndWin Campaign
- Multiplier&Win/Bingo Campaign
- Multiplier&Win_Crowncoins Campaign
- Bonus bets Campaign
- Multiplier&Win_And Slot Campaign
- Over Average Bet slot Campaign

## Supported schemas

The parser identifies the embedded header against the 12 schemas in the source specification. The schemas are defined as arrays in `js/galaxsys/parser.js` (`SCHEMAS`). Field names are normalized to the canonical names in `FIELD_MAP` before dashboard calculations and export.

## Normalized fields

`player_id`, `partner_name`, `game_name`, `game_type`, `round_id`, `cycle_id`, `bet_count`, `win_streak_count`, `cancel_streak_count`, `bet_amount`, `win_amount`, `avg_bet_amount`, `negative_ggr`, `multiplier`, `cashout_odd`, `round_crash_odd`, `bet_date_utc`, `first_bet_date_utc`, `last_bet_date_utc`, `window_from_utc`, `window_to_utc`, `notification_time_utc`.
