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
short: "Each source covers its own years: for example, the UN System organization figures cover {{years.entitySpending}}. Not every organization reports every year."
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "Committee on Contributions: honour roll", url: "https://www.un.org/en/ga/contributions/honourroll.shtml" }
  - { label: "Committee on Contributions, financial situation presentations", url: "https://www.un.org/en/ga/contributions/financial.shtml" }
uses: [ceb-coverage-by-year, rb-outstanding-snapshot]
owner: open-data
last_checked: 2026-12-16
status: current
---
Each source covers its own years:

- **UN System organizations, contributors:** {{years.entitySpending}}. Locations: {{years.geographicExpenses}}. Goals: {{years.sdgExpenses}}. Assessed contributions and payments: {{years.cebAssessments}}. The CEB data was retrieved on {{ceb.retrieved}}.
- **Pooled funds:** MPTF Office {{years.pooledFunds}}, OCHA {{years.ochaFunds}}.
- **UN Secretariat:** overview {{years.secretariatOverview}}, programme budget expenditure {{years.budgetPpb}}, trust funds {{years.budgetTrustFunds}}.
- **Regular-budget payments:** honour roll {{years.regularBudgetContributors}}, dated {{honour-roll.as-of}} for the latest year. Outstanding balances {{years.regularBudgetOutstanding}}, dated {{rb-outstanding.as-of}} for the latest year.

Not every organization reports every year, so a total for one year can include a different set of organizations from another year. For 2025, the International Trade Centre did not report to CEB. The notes published by CEB on each UN System page name the gaps.
