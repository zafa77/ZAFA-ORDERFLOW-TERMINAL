# zafa-mcp Worker

Lets a person's own Claude app write robots and test them in the ZAFA page they have open. Trial, BTC only. Not part of `dist/`; it is deployed separately.

| File | What it does |
|---|---|
| `worker.mjs` | `POST /api/mcp` (MCP, Streamable HTTP, no sessions), `/api/mcp/ws` (the open page), and the Durable Object `AiRoom` that joins the two |
| `tools.mjs` | The tools Claude sees, the robot guide and the instructions |

## Who gets in
- The page makes a random key (32 bytes) in the browser. Claude sends it as `Authorization: Bearer` or `x-api-key`; the page sends it as a WebSocket subprotocol. The object is named by the SHA-256 of the key.
- The key opens only the page that made it: read candles, test a robot in the sandbox, draw the test. No orders, no accounts.
- Nothing is stored and the code logs only error names. Leave request logs off.

## Cloudflare
- Worker `zafa-mcp`, main module `worker.mjs`, compatibility date 2026-06-01, route `zafaterminal.com/api/mcp*`.
- Bindings: `ROOM` (Durable Object class `AiRoom`, SQLite migration `v1`), `CALLS` (rate limit, namespace 7401, 60 per 60 s for a key), `PAGES` (rate limit, namespace 7402, 20 per 60 s for an address). No secrets.
- Free plan: an idle page sleeps (hibernation) and costs nothing; an object is awake only while a request runs. Requests count in the 100,000 a day shared by the account.
- Limits of Claude: 240 s and about 150,000 characters for a tool call. The object waits 100 s for the page.
