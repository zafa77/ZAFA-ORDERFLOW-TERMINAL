export const meta = {
  name: 'zafa-understand',
  description: 'Map the ZAFA code relevant to a feature or bug with parallel scouts, then write a short implementation plan',
  whenToUse: 'Before building a feature or fixing a bug that touches several files. args: "what to build or fix"',
  phases: [{ title: 'Map' }, { title: 'Plan' }],
}
const q = typeof args === 'string' ? args : (args && args.task) || ''
if (!q) throw new Error('Pass the feature or bug as args, e.g. "add a Time & Sales window"')
const run = (prompt, opts) => agent(prompt, opts).catch(() => { const o = Object.assign({}, opts); delete o.agentType; return agent(prompt, o) })
const AREAS = [
  { key: 'chart', p: 'terminal.html and terminal.js (chart, indicators, footprint, heatmap, replay, settings dialogs)' },
  { key: 'trade+bridge', p: 'zafa-trade.js, exec-core.js, prop-rules.js and bridge/*.mjs (orders, accounts, journal, Rithmic/cTrader bridge)' },
  { key: 'theme+modules+tests', p: 'zen.js, zen.css, holo.*, the other *.js modules, and scripts/*-tests.mjs plus scripts/build.mjs' },
]
phase('Map')
const maps = await parallel(AREAS.map(x => () => run(
  'Task: ' + q + '\nLook only in: ' + x.p + '. Find the code this task would read or change: exact current snippets with offsets, the settings/DOM ids involved, and how they connect. If this area is not involved, say so in one line.',
  { label: 'scout:' + x.key, phase: 'Map', agentType: 'zafa-scout', model: 'sonnet' })))
phase('Plan')
const plan = await agent(
  'Task: ' + q + '\nScout reports:\n' + maps.map((m, i) => '### ' + AREAS[i].key + '\n' + (m || '(no report)')).join('\n\n') +
  '\n\nWrite a short implementation plan for the ZAFA repository: which files and exact spots change, the steps in order, the tests to add to scripts/*-tests.mjs, which ?v= numbers to bump, and risks (especially order safety). Do not edit files.',
  { label: 'plan', phase: 'Plan' })
return { maps, plan }
