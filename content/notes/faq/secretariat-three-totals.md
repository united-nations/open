---
id: secretariat-three-totals
kind: faq
audience: public
group: which-number
rank: 1
question: "Why do the UN Secretariat totals differ between pages?"
datasets: [ceb-finance, arwo, ppb]
charts: [entities-treemap, secretariat-overview, programme-budget]
aliases: [Secretariat total, which number, Accounts, Expenditure, Budget report, chart label, source label, regular budget, bridge, reconciliation]
short: "The charts show figures from audited accounts, the Secretariat annual report or the programme budget."
see:
  - { label: "UN Secretariat in the Organizations chart", href: "/system/organizations/#entity=UN%20Secretariat" }
  - { label: "Secretariat overview", href: "/secretariat/" }
  - { label: "Programme budget", href: "/secretariat/programme-budget/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "A/80/6, proposed programme budget for 2026 (2024 expenditure)", url: "https://documents.un.org/api/symbol/access?s=A/80/6(Introduction)&l=en&t=pdf" }
  - { label: "Report of the Secretary-General on the Work of the Organization", url: "https://www.un.org/en/annualreport" }
uses: [arwo-scope, ceb-accrual-basis, regular-budget-definition, un-dpo-definition]
owner: open-data
last_checked: 2026-12-10
status: current
---
The labels identify the source of each 2024 figure.

- **Accounts.** CEB reports {{ceb.2024.secretariat}} for the UN Secretariat and {{ceb.2024.peacekeeping}} for Peacekeeping Operations.
- **Expenditure.** The Secretariat overview shows {{overview.2024.total}} from the annual report data.
- **Budget report.** The programme budget documents show {{ppb.2024.regular-budget}} in regular-budget expenditure.
