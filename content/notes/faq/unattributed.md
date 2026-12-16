---
id: unattributed
kind: faq
audience: public
group: which-number
rank: 10
question: "What do “Unattributed” and “not itemized” mean on the Contributors page?"
datasets: [ceb-finance]
charts: [contributors-treemap]
aliases: [Unattributed, not itemized, remainder, balance, missing contributors, unknown donor]
short: "They are calculated remainders: revenue that organizations reported in total but not under a named contributor."
see:
  - { label: "Contributors", href: "/system/contributors/" }
uses: [ceb-coverage-by-year, gaps-are-not-zero]
owner: open-data
last_checked: 2026-12-16
status: current
---
They are calculated remainders, not contributors:

- **“{category} (not itemized)”**, for example “Government (not itemized)”, is the part of a category total that an organization reported without naming the contributors.
- **“Unattributed”** is the part of an organization’s total revenue that it did not report under any contributor or category.

Both can be negative when the reported details add up to more than the total. How large they are depends on how much detail organizations reported in each year. For 2011 and 2012, no government contributor detail is available, so government contributions for those years are inside Unattributed.
