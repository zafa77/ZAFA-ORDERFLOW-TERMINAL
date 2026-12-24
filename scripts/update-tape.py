"""Older XYZ100 trades for the terminal, from Hydromancer's Reservoir archive (CC BY 4.0, credit: Hydromancer, Reservoir).

Reads the new days from the free Hugging Face copy and writes one small text file a day, in the format of server/tape/worker.mjs
(one line a minute: "minute start|1|rows"). .github/workflows/update-tape.yml puts them on the release `tape-xyz100`; the zafa-tape
Worker serves them. Usage: python scripts/update-tape.py OUT_DIR [days already published...]
"""
import json
import sys
import urllib.request
from pathlib import Path

COIN = 'xyz:XYZ100'
KEEP = 30
REPO = 'Hydromancer/hyperliquid-reservoir'
FOLDER = 'fills_perp/xyz'


def num(x):
    s = f'{round(x, 6):.6f}'.rstrip('0').rstrip('.')
    return '0' if s in ('', '-0') else s


def encode(rows):
    """rows: (ms, price, size, 'buy'|'sell') in order of execution."""
    lines, minute, out = [], None, []
    t = p = 0
    merged = []
    for ms, price, size, side in rows:
        if merged and merged[-1][0] == ms and merged[-1][1] == price and merged[-1][3] == side:
            merged[-1][2] += size
            merged[-1][4] += 1
        else:
            merged.append([ms, price, size, side, 1])
    for ms, price, size, side, n in merged:
        m = ms // 60000 * 60000
        if m != minute:
            if out:
                lines.append(f'{minute}|1|' + ';'.join(out))
            minute, out, t, p = m, [], m, 0
        out.append(f"{ms - t},{num(price - p)},{'-' if side == 'sell' else ''}{num(size)}" + (f',{n}' if n > 1 else ''))
        t, p = ms, price
    if out:
        lines.append(f'{minute}|1|' + ';'.join(out))
    return '\n'.join(lines)


def get_json(url, body=None):
    req = urllib.request.Request(url, json.dumps(body).encode() if body else None, {'Content-Type': 'application/json', 'User-Agent': 'zafa-tape'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main(out, have):
    import duckdb
    files = get_json(f'https://huggingface.co/api/datasets/{REPO}/tree/main/{FOLDER}?limit=1000')
    days = sorted(f['path'][-18:-8] for f in files if f['path'].endswith('.parquet'))[-KEEP:]
    for day in days:
        if day in have:
            continue
        local = Path(out) / 'day.parquet'
        urllib.request.urlretrieve(f'https://huggingface.co/datasets/{REPO}/resolve/main/{FOLDER}/fills_perp_xyz_{day}.parquet', local)
        # every trade is there twice, once per account: crossed = the side that took liquidity
        rows = duckdb.connect().execute(
            'SELECT epoch_ms("timestamp"), CAST(price AS DOUBLE), CAST(size AS DOUBLE), side FROM read_parquet(?, file_row_number=true) '
            'WHERE coin=? AND crossed ORDER BY "timestamp", file_row_number', [str(local), COIN]).fetchall()
        local.unlink()
        if not rows:
            print(day, 'no trades')
            continue
        start = rows[0][0] // 86400000 * 86400000
        candle = [c for c in get_json('https://api.hyperliquid.xyz/info', {'type': 'candleSnapshot', 'req': {'coin': COIN, 'interval': '1d', 'startTime': start, 'endTime': start}}) if c['t'] == start]
        if candle and abs(candle[0]['n'] - len(rows)) > candle[0]['n'] * .001:
            print(day, 'left out:', len(rows), 'trades here,', candle[0]['n'], 'on the exchange')
            continue
        (Path(out) / f'{day}.txt').write_text(encode(rows))
        print(day, len(rows), 'trades')


if __name__ == '__main__':
    main(sys.argv[1], set(sys.argv[2:]))
