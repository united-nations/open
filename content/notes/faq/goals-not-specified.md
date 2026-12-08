---
id: goals-not-specified
kind: faq
audience: public
group: which-number
rank: 7
question: "What do “Non-SDG” and “Not specified” mean on the Goals page?"
datasets: [ceb-finance]
charts: [goals-treemap]
aliases: [SDG, goals, Non-SDG, Not specified, negative, balance]
short: "One is expenditure that organizations reported as outside the goals; the other is the part of an organization’s total that it did not report against any goal."
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
uses: [sdg-snapshots-not-comparable]
owner: open-data
last_checked: 2026-12-06
status: current
---
“Non-SDG” is expenditure that organizations reported to CEB as outside the Sustainable Development Goals. “Not specified” is the rest of an organization’s total that it did not report against a goal or as Non-SDG; this site calculates it.

In 2024, of {{goals.2024.total}}, organizations reported {{goals.2024.goals}} against goals and {{goals.2024.non-sdg}} as Non-SDG; {{goals.2024.not-specified}} was not specified. A Not specified amount can be negative when an organization reports more against goals than its total.
