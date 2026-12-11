---
id: data-currency
kind: faq
audience: public
group: using-data
rank: 5
question: "Which years and reporting dates do the figures cover?"
datasets: [ceb-finance, arwo, ppb, rb-honour-roll, rb-outstanding, pk-budget]
charts: [entities-treemap, secretariat-overview, programme-budget, rb-contributors]
aliases: [latest year, final, provisional, not final, update, "2025", coverage]
short: "The UN System financial data covers 2025, and 2024 is the latest year that includes the International Trade Centre."
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "Committee on Contributions: honour roll", url: "https://www.un.org/en/ga/contributions/honourroll.shtml" }
  - { label: "Committee on Contributions, financial situation presentations", url: "https://www.un.org/en/ga/contributions/financial.shtml" }
uses: [ceb-coverage-by-year, rb-outstanding-snapshot]
owner: open-data
last_checked: 2026-12-10
status: current
---
The CEB financial data was retrieved on {{ceb.retrieved}}. The International Trade Centre did not report for 2025.

The regular-budget honour roll is dated {{honour-roll.as-of}}. The outstanding balances are dated {{rb-outstanding.as-of}}.
