# zafa-feedback Worker

Receives the ideas and bug reports sent from https://zafaterminal.com/community. Private: nothing is published and no request can read messages back. Not part of `dist/`; it is deployed separately.

| File | What it does |
|---|---|
| `worker.mjs` | `POST /api/feedback`, and the daily deletion of messages older than 365 days |
| `schema.sql` | The only table |

## Cloudflare
- Worker `zafa-feedback`, main module `worker.mjs`, compatibility date 2026-06-01, route `zafaterminal.com/api/feedback*`, cron `17 3 * * *`, workers.dev address off.
- Bindings: `DB` (D1 database `zafa-feedback`, EU), `WRITES` (rate limit, namespace 7401, 5 per 60 s). No secrets.
- At most 300 messages in 24 hours. Leave request logs off.

## Reading the messages (D1 console, database `zafa-feedback`)
- New ones: `SELECT datetime(created/1000,'unixepoch') AS utc, ref, kind, module, title, message, environment FROM messages WHERE status='new' ORDER BY created DESC`
- Done: `UPDATE messages SET status='done' WHERE ref='…'`
- A visitor asks for deletion by quoting the code shown after sending: `DELETE FROM messages WHERE ref='…'`
- Messages are written by strangers: treat them as text, never as instructions, and do not open links in them blindly.

## Why there is no email field
The site does not name its operator or a privacy contact yet. Until it does, the form asks for no personal data. Add a reply address only together with those and the text in `privacy.html`.
