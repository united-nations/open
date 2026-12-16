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
- **Other revenue:** {{revenue.2025.other}}, for example from sales of goods and services and investment income.

For 2015, the shares were {{revenue.2015.earmarked}} earmarked, {{revenue.2015.core}} core, {{revenue.2015.assessed}} assessed and {{revenue.2015.other}} other, of {{revenue.2015.total}}. Fewer organizations reported in 2015, so the two years are not fully comparable.

The trend chart on the Contributors page shows the shares for every year, and the panel of each organization shows its own mix.
