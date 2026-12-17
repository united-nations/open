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
Each total measures something different. For 2025:

- **UN System pages: {{ceb.2025.secretariat}} for the UN Secretariat and {{ceb.2025.peacekeeping}} for Peacekeeping Operations.** Expenses from the audited financial statements, as reported to CEB. Units with their own financial statements, such as UNEP and UNODC, are separate organizations there.
- **Secretariat overview: {{overview.2025.total}}.** The data for the Secretary-General’s annual report, by department, office and mission, with UNEP, UNODC, UN-Habitat, the International Trade Centre and the International Residual Mechanism for Criminal Tribunals. Peacekeeping is the expenditure for July 2024 to June 2025 ({{overview.2025.peacekeeping}}).
- **Programme budget page: {{ppb.2025.regular-budget}}.** Regular-budget expenditure only, from the budget documents, gross of staff assessment.

Do not add these totals together or compare them as if they measured the same thing.
