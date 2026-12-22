---
description: Run the ZAFA UI/UX audit (visuals, layout, buttons, motion, 2D/3D) and write a ranked report
argument-hint: "[pages or focus, e.g. terminal.html or 'motion only']"
---

Use the `ui-ux-auditor` agent to audit ZAFA Orderflow Terminal. Focus: $ARGUMENTS (if empty, audit every page).
It builds dist/, runs `node scripts/ui-audit.mjs`, reviews every screenshot and the code behind it, and writes
`docs/ui-audit/<today>.md` in Romanian, compared with the previous report if there is one.
Then give me the five most important findings in a few lines.
