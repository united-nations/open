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
short: "Each total measures something different: the audited accounts (UN System pages), the annual-report data (Secretariat overview) or regular-budget expenditure only (Programme budget)."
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
last_checked: 2026-12-17
status: current
---
Each total measures something different:

- **UN System pages: UN Secretariat and Peacekeeping Operations.** Expenses from the audited financial statements, as reported to CEB. Entities with their own financial statements, such as UNEP and UNODC, are separate organizations there.
- **Secretariat overview.** The data for the Secretary-General’s annual report, by department, office and mission, with UNEP, UNODC, UN-Habitat, the International Trade Centre and the International Residual Mechanism for Criminal Tribunals. Peacekeeping is the expenditure for the July–June year that ends in the year shown.
- **Programme budget page.** Regular-budget expenditure only, from the budget documents, gross of staff assessment.

Do not add these totals together or compare them as if they measured the same thing.
