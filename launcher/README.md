# ZAFA launcher (Windows)

One click starts the local ZAFA Bridge without a console window, opens the terminal in your default browser and
puts a **Z** icon next to the clock.

## Install (once)

```powershell
git clone https://github.com/zafa77/ZAFA-ORDERFLOW-TERMINAL.git E:\ZAFA
powershell -ExecutionPolicy Bypass -File E:\ZAFA\launcher\install.ps1 -Kit "E:\path\to\RProtocolAPI\...\proto"
```

`-Startup` also starts ZAFA with Windows (it can be switched on or off later from the tray icon).
Needs Node.js (LTS) and Git. The Rithmic kit stays where it is; only its path is remembered.

## Tray icon (right click)

| Item | What it does |
| --- | --- |
| Deschide terminalul / Multi-chart | opens the page (double click on the icon does the same) |
| Repornește conectorul | stops and starts the bridge; reload the page and log in again |
| Kit Rithmic… | choose the `proto` folder of the R\|Protocol kit |
| Pornește cu Windows | adds or removes the shortcut in the Startup folder |
| Actualizează ZAFA | `git pull --ff-only`, then restarts the bridge |
| Deschide jurnalele | `%APPDATA%\ZAFA\logs` (bridge log per day, Rithmic session log `conformance.jsonl`) |
| Închide ZAFA | stops the bridge and removes the icon |

If the bridge stops by itself it is restarted (at most 3 times in 10 minutes).

## Files

* settings: `%APPDATA%\ZAFA\launcher.json` (kit path, port; no passwords)
* saved cTrader login: `%APPDATA%\ZAFA\ctrader.vault` (encrypted for your Windows user, only if you ticked Remember)
* risk-guard state: `%USERPROFILE%\.zafa-bridge\guard.json`

Self test without a window: `powershell -ExecutionPolicy Bypass -File launcher\zafa.ps1 -SelfTest -Port 8799`.
