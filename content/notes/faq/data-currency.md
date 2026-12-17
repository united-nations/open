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
short: "The UN System financial data covers years up to 2025, but not every organization reports every year."
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "Committee on Contributions: honour roll", url: "https://www.un.org/en/ga/contributions/honourroll.shtml" }
  - { label: "UN Secretariat, financial situation presentations", url: "https://www.un.org/en/ga/contributions/financial.shtml" }
uses: [ceb-coverage-by-year, rb-outstanding-snapshot]
owner: open-data
last_checked: 2026-12-13
status: current
---
The CEB financial data was retrieved on {{ceb.retrieved}}. Not every organization reports every year. The notes published by CEB name the organizations that CEB added from 2017 to 2021. Three other organizations start later: United Nations Volunteers in 2020, the United Nations Interregional Crime and Justice Research Institute in 2021 and the International Residual Mechanism for Criminal Tribunals in 2022.

The regular-budget honour roll is dated {{honour-roll.as-of}}. The outstanding balances are dated {{rb-outstanding.as-of}}.
