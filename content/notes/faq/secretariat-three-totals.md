---
id: secretariat-three-totals
kind: faq
audience: public
group: which-number
rank: 1
question: "Why do the UN Secretariat totals differ between pages?"
datasets: [ceb-finance, arwo, ppb]
charts: [entities-treemap, secretariat-overview, programme-budget]
aliases: [Secretariat total, which number, accounts, annual report, budget documents, regular budget]
short: "The pages use figures from audited accounts, the Secretariat annual report and the programme budget documents."
see:
  - { label: "UN Secretariat in the Organizations chart", href: "/system/organizations/#entity=UN%20Secretariat" }
  - { label: "Secretariat overview", href: "/secretariat/" }
  - { label: "Programme budget", href: "/secretariat/programme-budget/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "A/81/6, proposed programme budget for 2027 (2025 expenditure)", url: "https://documents.un.org/api/symbol/access?s=A/81/6(Introduction)&l=en&t=pdf" }
  - { label: "Report of the Secretary-General on the Work of the Organization", url: "https://www.un.org/en/annualreport" }
uses: [arwo-scope, ceb-accrual-basis, regular-budget-definition, un-dpo-definition]
owner: open-data
last_checked: 2026-12-16
status: current
---
The pages use different sources. For 2025:

- **UN System pages.** CEB reports {{ceb.2025.secretariat}} for the UN Secretariat and {{ceb.2025.peacekeeping}} for Peacekeeping Operations, from audited accounts.
- **Secretariat overview.** The annual report data shows {{overview.2025.total}}. This total combines budget expenditure and financial-statement figures. The 2025 assessed figure for the Residual Mechanism is its approved budget, because no printed 2025 expenditure was available.
- **Programme budget.** The budget documents show {{ppb.2025.regular-budget}} in regular-budget expenditure.
