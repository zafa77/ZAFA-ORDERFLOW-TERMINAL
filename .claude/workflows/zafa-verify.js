export const meta = {
  name: 'zafa-verify',
  description: 'Build and test ZAFA; optionally the Rithmic conformance log and a UI flow in Chrome',
  whenToUse: 'After a change, before commit. args: {conformance?: true, ui?: "flow to click through on the demo bridge"}',
  phases: [{ title: 'Verify' }],
}
const a = args || {}
// Fall back to a plain subagent if the custom type is not registered in this session.
const run = (prompt, opts) => agent(prompt, opts).catch(() => { const o = Object.assign({}, opts); delete o.agentType; return agent(prompt, o) })
phase('Verify')
const jobs = [() => run(
  'Run the ZAFA build and tests from the repository folder and check ?v= bumps for changed JS/CSS files.' +
  (a.conformance ? ' Also run the Rithmic conformance check and list the steps that are not done.' : '') +
  ' Report PASS/FAIL in at most 15 lines.',
  { label: 'build+tests', phase: 'Verify', agentType: 'zafa-verifier', model: 'haiku' })]
if (a.ui) jobs.push(() => run(
  'Check this flow in Chrome on the demo bridge (http://127.0.0.1:8779/terminal.html, start it if needed and stop it after): ' + a.ui,
  { label: 'ui', phase: 'Verify', agentType: 'zafa-ui-checker' }))
const [build, ui] = await parallel(jobs)
return { build, ui: a.ui ? ui : 'not requested' }
