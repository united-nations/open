---
id: goals-not-specified-sources
kind: method
audience: internal
datasets: [ceb-finance]
short: "Review sources for the question goals-not-specified. Internal; never shown."
owner: open-data
last_checked: 2026-12-10
status: current
---
The public answer identifies the reported Non-SDG category and the signed balance Open UN calculates.

Sources and checks behind the public answer `goals-not-specified` (round 3 review, 6 December 2026):

- public/data/sdg-expenses-2024.json: goals 1–17 54.92bn, non_sdg 11.06bn, sdg_not_specified 0.065bn; total 66.04bn. Negative Not specified example: IOM -33.1m.
- Definitions: docs/data-fusion-expenses.md, 'SDG reconciliation': Non-SDG is CEB's reported x00; Not specified is total minus reported SDGs 1–17 and Non-SDG, signed.
