export const meta = {
  name: 'zafa-review',
  description: 'Review the current ZAFA diff on 3 dimensions, then adversarially verify each finding',
  whenToUse: 'Before committing a non-trivial change. args: {diff?: "git diff range, default HEAD", focus?: "what changed"}',
  phases: [{ title: 'Review' }, { title: 'Verify' }],
}
const a = args || {}
const diff = a.diff || 'HEAD'
const ctx = 'Review the change shown by `git diff ' + diff + '` (and `git diff --cached`) in the ZAFA repository.' + (a.focus ? ' The change is about: ' + a.focus + '.' : '')
const run = (prompt, opts) => agent(prompt, opts).catch(() => { const o = Object.assign({}, opts); delete o.agentType; return agent(prompt, o) })
const FINDINGS = { type: 'object', properties: { findings: { type: 'array', items: { type: 'object', properties: {
  file: { type: 'string' }, where: { type: 'string' }, defect: { type: 'string' }, scenario: { type: 'string' } },
  required: ['file', 'defect', 'scenario'] } } }, required: ['findings'] }
const VERDICTS = { type: 'object', properties: { verdicts: { type: 'array', items: { type: 'object', properties: {
  index: { type: 'number' }, real: { type: 'boolean' }, reason: { type: 'string' } }, required: ['index', 'real', 'reason'] } } }, required: ['verdicts'] }
const DIMS = [
  { key: 'correctness', p: 'Find correctness bugs only: wrong conditions, bar/tick/price math (internal price = real/TICK), state not reset on market/account/replay change, duplicated listeners, missing DOM ids.' },
  { key: 'order-safety', p: 'Find order-safety and security problems only: any path where an order reaches a live account by mistake (replay, Multi-chart grid, wrong account, production Rithmic without --approved), SL/TP on the wrong side or from another market, secrets in front-end files or logs, unsafe innerHTML, weakened _headers.' },
  { key: 'project-rules', p: 'Find broken project rules only: // comments inside minified one-line files, JS/CSS changed without a ?v= bump in every HTML page loading it, *.proto or *.jsonl added to git, user-visible text missing its Romanian/English pair where the file has both.' },
]
const results = await pipeline(DIMS,
  d => run(ctx + ' ' + d.p + ' Report only real defects with a concrete failure scenario; an empty list is fine.',
    { label: 'review:' + d.key, phase: 'Review', agentType: 'zafa-reviewer', schema: FINDINGS }),
  (r, d) => r && r.findings.length
    ? run(ctx + ' Try hard to refute each of these ' + d.key + ' findings by reading the actual code; mark real=true only if it survives. Findings: ' + JSON.stringify(r.findings.map((f, i) => Object.assign({ index: i }, f))),
        { label: 'verify:' + d.key, phase: 'Verify', agentType: 'zafa-reviewer', schema: VERDICTS })
        .then(v => ({ dim: d.key, findings: r.findings, verdicts: v ? v.verdicts : [] }))
    : { dim: d.key, findings: [], verdicts: [] })
const confirmed = [], unverified = []
for (const r of results.filter(Boolean)) r.findings.forEach((f, i) => {
  const v = r.verdicts.find(x => x.index === i)
  if (!v) unverified.push(Object.assign({ dim: r.dim }, f))
  else if (v.real) confirmed.push(Object.assign({ dim: r.dim, why: v.reason }, f))
})
log(confirmed.length + ' confirmed, ' + unverified.length + ' unverified')
return { confirmed, unverified }
