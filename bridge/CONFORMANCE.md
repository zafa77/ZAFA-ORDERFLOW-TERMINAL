# Rithmic conformance: test run on Rithmic Test

This is the scenario to run before asking Rithmic for conformance, and again if Rithmic watches a session. Everything happens on **Rithmic Test** with **1 MNQ**. The owner places every order. The bridge only records what happens.

Rithmic gives the exact list of tests. This checklist covers the functions ZAFA uses, so the log can answer their questions.

## 1. Start with a session log

```
node bridge/zafa-bridge.mjs --kit "<R|Protocol kit>/proto" --log conformance.jsonl
```

`--log` writes every request and response, one JSON object per line. The user name and the password are replaced with `***`. Market data is left out unless you add `--log-md`. The file stays on your computer: send it only if Rithmic asks, and read it first.

Production systems such as LucidTrading are refused until the bridge is started with `--approved`. Only do that after Rithmic approves the app and gives you the app name and the gateway.

## 2. Checklist

| # | Step | What to check |
|---|---|---|
| 1 | Log in to **Rithmic Test**. First time without, then with **Reconnect automatically** | 4 plants log in (ticker, order, P&L, history). The account and the trade route appear |
| 2 | Choose **MNQ**, then **ES**, then MNQ again | Last price, bid/ask and order book update. The previous contract is unsubscribed |
| 3 | Change the timeframe (1m, 5m, 1D) | History bars load (time bar replay) |
| 4 | **Market** buy 1, then **Flatten** | Fill, position +1, then 0. P&L updates |
| 5 | **Limit** buy 1 well below the market, drag it to a new price, then cancel it | Order working, modify accepted, cancel completes |
| 6 | **Stop** sell 1 below the market, then cancel it | Stop working, then cancelled |
| 7 | Market buy 1 with **TP and SL** (bracket) | Entry fills. TP and SL appear as working orders. If the fill is away from the last price, the bridge then moves each leg to the exact price chosen on the chart (`RequestModifyOrder`, logged as `bracket SL … → …`) |
| 7b | With a position open and no SL, drag **+SL** on the chart | A closing sell stop for the whole position is sent (`RequestNewOrder`). When the position goes flat, any leftover SL/TP is cancelled (`flat · cancel leftover`) |
| 8 | Drag the **SL** closer, or turn on break-even/trailing and let it move | The modify on the bracket stop is accepted (check `ResponseModifyOrder` in the log). If Rithmic rejects it, note the response code: the bracket stop then needs `RequestUpdateStopBracketLevel` |
| 9 | **Cancel all**, then **Flatten** | No working orders, position 0 |
| 10 | With auto-reconnect on, turn the network off for ~10 s, then on | Status "reconnecting", then "reconnected". Orders, positions and market data come back |
| 11 | Same with auto-reconnect off | The panel says the connection was lost and asks you to log in again |
| 12 | **Disconnect** in the panel, then Ctrl+C | Logout on every plant. The bridge stops |

The local risk guard runs before every order. An order it refuses never reaches Rithmic. That is visible in the log: there is no `RequestNewOrder` for it.

## 3. What the bridge sends

- Login: `RequestLogin` on each plant, with `template_version 5.55`, `app_name`, `app_version`, `system_name`, `infra_type`. Heartbeat at the interval Rithmic returns.
- Account: `RequestLoginInfo`, `RequestAccountList`, `RequestTradeRoutes` (with updates), `RequestSubscribeForOrderUpdates`, `RequestPnLPositionUpdates`, `RequestPnLPositionSnapshot`, `RequestShowOrders`.
- Market data: `RequestFrontMonthContract`, `RequestMarketDataUpdate` (subscribe/unsubscribe), `RequestTimeBarReplay`.
- Orders: `RequestNewOrder`, `RequestBracketOrder`, `RequestModifyOrder`, `RequestCancelOrder`, `RequestCancelAllOrders`, `RequestExitPosition`. All are `MANUAL`.
- Logout: `RequestLogout` on each plant. A `ForcedLogout` from Rithmic ends the session, and the bridge never reconnects after it.
