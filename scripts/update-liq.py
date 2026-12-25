"""Finds which Hyperliquid traders hold BTC or ETH now, largest positions first, for the Worker zafa-liq (server/liq/README.md).

Usage: python scripts/update-liq.py OUT_FILE [ACCOUNTS]
Candidates come from Hyperliquid's public leaderboard: the largest accounts that traded this month. Each is asked for its positions,
under the limit of 1,200 weight a minute per IP (a question weighs 2). The file holds addresses only, no sizes.
"""
import json, sys, threading, time, urllib.request

BOARD = 'https://stats-data.hyperliquid.xyz/Mainnet/leaderboard'
INFO = 'https://api.hyperliquid.xyz/info'
RATE = 520  # questions a minute
KEEP = 800  # traders the Worker can follow


def candidates(board, count):
    def traded(row):
        return float(dict(row['windowPerformances']).get('month', {}).get('vlm', 0)) > 0
    rows = [r for r in board['leaderboardRows'] if traded(r)]
    rows.sort(key=lambda r: -float(r['accountValue']))
    return [r['ethAddress'].lower() for r in rows[:count]]


def notional(state):
    return sum(abs(float(a['position']['positionValue'])) for a in state['assetPositions'] if a['position']['coin'] in ('BTC', 'ETH'))


def ask(body, tries=4):
    for n in range(tries):
        try:
            request = urllib.request.Request(INFO, json.dumps(body).encode(), {'Content-Type': 'application/json'})
            return json.loads(urllib.request.urlopen(request, timeout=20).read())
        except Exception:
            time.sleep(6 * (n + 1))
    return None


def main(out, count):
    users = candidates(json.loads(urllib.request.urlopen(BOARD, timeout=120).read()), count)
    if len(users) < 100:
        sys.exit('The leaderboard is empty or has a new format')
    found, failed, turn, lock, begun = [], [0], [0], threading.Lock(), time.time()

    def work():
        while True:
            with lock:
                i = turn[0]
                turn[0] += 1
            if i >= len(users):
                return
            time.sleep(max(0, begun + i * 60 / RATE - time.time()))
            state = ask({'type': 'clearinghouseState', 'user': users[i]})
            if state is None:
                failed[0] += 1
            elif notional(state) > 0:
                found.append((notional(state), users[i]))

    threads = [threading.Thread(target=work) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    if failed[0] > len(users) * .1:
        sys.exit(f'{failed[0]} of {len(users)} questions failed')
    found.sort(reverse=True)
    with open(out, 'w', newline='\n') as f:
        f.write('\n'.join([str(int(time.time() * 1000))] + [a for _, a in found[:KEEP]]) + '\n')
    print(f'{len(users)} accounts read, {failed[0]} failed, {len(found)} hold BTC or ETH, {min(len(found), KEEP)} kept')


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 7000)
