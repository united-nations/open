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
last_checked: 2026-12-16
status: current
---
Each total measures something different. For 2025:

- **UN System pages: {{ceb.2025.secretariat}} for the UN Secretariat and {{ceb.2025.peacekeeping}} for Peacekeeping Operations.** These are expenses from the audited financial statements, as reported to CEB. They cover all sources of money, but leave out units with their own statements, such as UNEP and UNODC. Use them to compare the Secretariat with other UN organizations.
- **Secretariat overview: {{overview.2025.total}}.** The data for the Secretary-General’s annual report, by department, office and mission. It adds UNEP, UNODC, UN-Habitat, the International Trade Centre and the International Residual Mechanism for Criminal Tribunals. It combines preliminary regular-budget expenditure prepared for the annual report, extrabudgetary expenses mostly from the financial statements, and peacekeeping expenditure for the July–June year that ends in the year shown: {{overview.2025.peacekeeping}} for July 2024 to June 2025.
- **Programme budget page, regular budget: {{ppb.2025.regular-budget}}.** Regular-budget expenditure from the budget documents. The page also shows other assessed and extrabudgetary money for information. It is gross: it includes staff assessment, whose income is credited to Member States through the Tax Equalization Fund.

The totals should not be compared as if they measured the same thing.
