# zafa-game Worker

Public leaderboard of the 20-second game on the home page of https://zafaterminal.com. No accounts. Not part of `dist/`; it is deployed separately.

| File | What it does |
|---|---|
| `worker.mjs` | `/api/game/board`, `/round` (WebSocket), `/submit`, `/remove` |
| `round.mjs` | One round: makes the price step by step, fills the orders, calculates the result |
| `names.mjs` | Nickname rules and the list of refused words (English and Romanian) |
| `schema.sql` | The only table |

## What a score can be trusted for
- The page never knows a future price and never states a result: the server signs its own, for 15 minutes, for one player key.
- Not covered: a program that plays by itself. Orders are limited to 60 a round and rounds to 6 a minute per address.
- Two people with separate browsers can hold two entries; so can one person with two browsers.

## Cloudflare
- Worker `zafa-game`, main module `worker.mjs`, compatibility date 2026-06-01, route `zafaterminal.com/api/game/*`.
- Bindings: `DB` (D1 database `zafa-game`), `ROUNDS` (rate limit, namespace 7301, 6 per 60 s), `WRITES` (rate limit, namespace 7302, 10 per 60 s), `GAME_SECRET` (random secret made at the first deployment, seen by nobody). Keep `keep_bindings: ["secret_text"]` when uploading again; a new secret only makes unsent results invalid.
- Everything fits the free plan. Rounds run in the Worker itself, not in a Durable Object, because the cTrader relay needs that daily allowance. The board is cached for 30 seconds.

## Looking after the list (D1 console, database `zafa-game`)
- Hide a nickname the filter missed: `UPDATE players SET hidden=1 WHERE name='…'` (stays hidden when that player sends again; add the word to `names.mjs`).
- Delete an entry on request: `DELETE FROM players WHERE name='…'`.
- The list refreshes within 30 seconds.
