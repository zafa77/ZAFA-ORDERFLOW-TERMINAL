// Example robot file for the ZAFA terminal (Paper only). Load it in Strategy Builder > Robot > My own robot.
// It buys when a 5-minute candle closes above the high of the last 20 candles. An example of the format, not advice.
//
// robot({...}) describes the robot:
//   minutes    chart it needs          days       history it gets before it starts
//   maxQty     most contracts it asks  lossLimit  suggested loss at which the platform stops it
//   params     settings the user can change (numbers and yes/no)     dataFile  optional extra file, read as api.data (text)
// onBar(bar, api) runs once for each closed candle, first over the history (api.live = false, orders are ignored), then live.
//   bar: {t (start, ms), o, h, l, c, v}
//   api.buy / api.sell({qty, stop, target})  distances in price, stop is required      api.exit()
//   api.position {side, qty, entry, open} or null     api.account {balance, dayPnl, robotPnl}     api.market {symbol, tick, pointValue}
//   api.params     api.store (kept between runs)     api.note(text)     api.fail(text) stops the robot     api.ny(t) -> {date, minute}
let highs = [];
robot({
  name: 'Breakout example', minutes: 5, days: 2, maxQty: 1, lossLimit: 200,
  params: { candles: 20, targetTimesStop: 2 },
  onStart() { highs = []; },
  onBar(bar, api) {
    const n = api.params.candles, top = highs.length >= n ? Math.max(...highs.slice(-n)) : Infinity;
    highs.push(bar.h); if (highs.length > 500) highs = highs.slice(-n);
    if (!api.position && bar.c > top) { const stop = Math.max(bar.h - bar.l, api.market.tick * 4); api.buy({ qty: 1, stop, target: stop * api.params.targetTimesStop }); }
  },
});
