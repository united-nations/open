---
id: earmarked-share
kind: faq
audience: public
group: money-terms
rank: 3
question: "How much of the UN System’s revenue is earmarked?"
datasets: [ceb-finance]
charts: [contributors-treemap]
aliases: [earmarked share, earmarking, core share, flexible funding, multi-bi, assessed share, percentage, funding quality]
short: "For 2025, {{revenue.2025.earmarked}} of the revenue that UN System organizations recorded was voluntary earmarked, {{revenue.2025.core}} voluntary core and {{revenue.2025.assessed}} assessed."
see:
  - { label: "Contributors", href: "/system/contributors/" }
uses: [ceb-revenue-not-cash, ceb-coverage-by-year]
owner: open-data
last_checked: 2026-12-16
status: current
---
For 2025, UN System organizations recorded {{revenue.2025.total}} in revenue:

- **Voluntary earmarked:** {{revenue.2025.earmarked}}
- **Voluntary core:** {{revenue.2025.core}}
- **Assessed:** {{revenue.2025.assessed}}
- **Revenue from other activities:** {{revenue.2025.other}}, for example from sales of goods and services, revenue from other UN organizations and investment income.

The shares change from year to year. The trend chart on the Contributors page shows them for every year in its percentage view, and the panel of each organization shows its own mix. Not every organization reports every year, so compare years with care. The total is gross: money that one UN organization passes to another can count twice.
