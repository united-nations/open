---
id: contributor-change
kind: faq
audience: public
group: payments
rank: 6
question: "Why does a contributor’s total rise or fall sharply from one year to the next?"
datasets: [ceb-finance]
charts: [contributors-treemap]
aliases: [drop, fall, increase, change, cut, multi-year, spike, decline, trend, coverage]
short: "Contributions are recorded when they are agreed, so a large multi-year agreement can raise one year, and totals also change when organizations report contributor detail for some years only."
see:
  - { label: "Contributors", href: "/system/contributors/" }
uses: [ceb-revenue-not-cash, ceb-coverage-by-year]
owner: open-data
last_checked: 2026-12-16
status: current
---
A change can be real, for example when a government changes its funding, but there are also reasons in the way the data is recorded:

- **Timing.** Organizations record a voluntary contribution when it is agreed. Some record a multi-year agreement in full in the year it is signed, so that year looks high and the following years look low, although the money is used over several years.
- **Reporting coverage.** Not every organization reports every year, and some years have less contributor detail. Amounts without contributor detail appear as “Unattributed” or “not itemized”, not under a contributor.

To see where a change comes from, open the contributor’s panel and compare the amounts for each organization in the two years.
