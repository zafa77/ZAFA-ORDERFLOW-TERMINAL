// What Claude can do in ZAFA. There is no tool that places an order or starts a robot: the person does that on the page.
const num=(description,minimum,maximum)=>({type:'number',description,minimum,maximum});
const read={readOnlyHint:true,destructiveHint:false,openWorldHint:false},write={readOnlyHint:false,destructiveHint:false,openWorldHint:false};
const MINUTES={type:'integer',enum:[1,3,5,15,30,60,120,240,480,720,1440],description:'Candle size in minutes'};

export const INSTRUCTIONS=`ZAFA Terminal is a trading chart that the person keeps open in a browser on zafaterminal.com. These tools let you write a trading robot in JavaScript, test it on past BTC candles inside that page and show the result on the chart.
Call robot_guide before you write a robot: it has the file format and the rules.
Everything here is a test on past prices or simulated money (Paper). You cannot start a robot or place an order: the person loads the robot in ZAFA and presses Start.
Report test results as they are, losses and warnings included. Say when there are few trades, and do not present a result as a forecast or as advice. When you change a robot again and again on the same candles, say that the result is fitted to them.
If a tool says that ZAFA is not open, ask the person to open the page and leave it open.`;

export const GUIDE=`# Robot file for ZAFA
Plain JavaScript that calls robot({...}) once. It runs in a sandbox: no network, no storage, no DOM, no imports.

robot({
  name: 'EMA cross',        // up to 60 characters; the same name replaces the earlier version
  minutes: 15,              // candle size it works on: 1, 3, 5, 15, 30, 60, 120, 240, 480, 720 or 1440
  days: 5,                  // history it needs before it may trade, 1 to 20
  maxQty: 1,                // most contracts it asks for; on BTC one contract is 0.1 BTC unless the person changed it
  lossLimit: 200,           // $ lost at which ZAFA stops the robot
  params: { fast: 9 },      // settings the person can change: numbers and true/false only
  onStart(api) { },         // reset your variables here
  onBar(bar, api) { }       // once for each CLOSED candle: first the history (api.live is false, orders are ignored), then live
});

bar: { t (candle start, ms UTC), o, h, l, c, v }
api.buy({ qty, stop, target }) / api.sell({ qty, stop, target })
    stop and target are DISTANCES in price (dollars on BTC), not price levels. stop is required, target is optional.
api.exit()            close the position. To reverse, call api.exit() and then api.sell(...) in the same onBar.
api.position          null or { side: 'buy' | 'sell', qty, entry, open }
api.account           { balance, dayPnl, robotPnl }
api.market            { symbol, tick, pointValue }
api.params, api.store (small object kept between live runs), api.note('short text'), api.fail('reason') stops the robot
api.ny(t)             { date: 'YYYY-MM-DD', minute } in New York time

## Rules
- An order from a closed candle is filled at the open of the next one. One position at a time: an order while in a position is ignored unless api.exit() came first.
- If the stop and the target are both inside one candle, the test counts the stop.
- Keep your own arrays or running values for indicators. Update them on every bar, during history too, and return early until there is enough data.
- Use only the bars you were given. There are no order book or footprint data here.

## Example
let fast, slow, was;
robot({
  name: 'EMA cross', minutes: 15, days: 5, maxQty: 1, lossLimit: 200,
  params: { fast: 9, slow: 21, stopPercent: 1 },
  onStart() { fast = slow = was = undefined; },
  onBar(bar, api) {
    const p = api.params, ema = (e, n) => e === undefined ? bar.c : e + (bar.c - e) * 2 / (n + 1);
    fast = ema(fast, p.fast); slow = ema(slow, p.slow);
    const up = fast > slow, crossed = was !== undefined && up !== was; was = up;
    if (!crossed) return;
    if (!up) { api.exit(); return; }
    if (!api.position) api.buy({ qty: 1, stop: bar.c * p.stopPercent / 100 });
  }
});

## Then
test_robot runs it, show_robot draws its trades on the person's chart. To run it on Paper the person presses "Put in Robot" in the Claude window of ZAFA and then Start.`;

export const TOOLS=[
 {name:'robot_guide',title:'How to write a ZAFA robot',description:'Returns the robot file format, its rules and a working example. Read it before writing or changing a robot.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:read},
 {name:'zafa_status',title:'Check that ZAFA is open',description:'Tells whether the ZAFA page is open and connected, what chart it shows, the contract size, and which robots made here are saved in it.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:read},
 {name:'read_candles',title:'Read past BTC candles',description:'Returns the latest closed BTC candles (Hyperliquid) as CSV: time UTC, open, high, low, close, volume. For looking at the market; test_robot loads its own candles.',
  inputSchema:{type:'object',properties:{minutes:MINUTES,count:{type:'integer',description:'How many candles, default 100',minimum:1,maximum:500}},required:['minutes'],additionalProperties:false},annotations:read},
 {name:'test_robot',title:'Test a robot on past candles',description:'Runs a robot file over past BTC candles inside the open ZAFA page and returns profit after fees, largest drop, win rate, both halves of the period, the last trades and warnings. The robot is saved in the page under its name; the same name replaces the earlier version made here. No order is placed.',
  inputSchema:{type:'object',properties:{code:{type:'string',description:'The complete robot file, as robot_guide describes. Leave out to test a saved robot again.',maxLength:100000},name:{type:'string',description:'Name of a saved robot, used when code is left out',maxLength:60},
   params:{type:'object',description:'Values for the robot\'s own params, by name (numbers or true/false)',additionalProperties:{type:['number','boolean']}},
   candles:{type:'integer',description:'How many past candles to load, default 5000 (the most the source gives)',minimum:200,maximum:5000},
   fee_percent:num('Fee per side in % of the traded value, default 0.045 (assumed exchange fee for market orders)',0,1),slippage_ticks:{type:'integer',description:'Worse fill at entry and stop, in ticks of 1 $, default 1',minimum:0,maximum:100}},additionalProperties:false},annotations:write},
 {name:'show_robot',title:'Show a tested robot on the chart',description:'Switches the open ZAFA chart to BTC and the robot\'s candle size and draws the trades of its last test. Refused while a robot is running on Paper.',
  inputSchema:{type:'object',properties:{name:{type:'string',description:'Name of the robot, as saved by test_robot',maxLength:60}},required:['name'],additionalProperties:false},annotations:write}
];
