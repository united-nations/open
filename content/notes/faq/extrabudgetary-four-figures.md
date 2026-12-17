---
id: extrabudgetary-four-figures
kind: faq
audience: public
group: which-number
rank: 3
question: "Why do the extrabudgetary totals of the Secretariat differ between pages?"
datasets: [ceb-finance, trust-funds, arwo, ppb]
charts: [secretariat-overview, programme-budget, trust-funds]
aliases: [extrabudgetary, voluntary, trust funds, which number]
short: "Each figure counts the Secretariat’s money outside its assessed budgets at a different step or for different entities: revenue, trust fund expenditure, the overview, or the budget documents."
see:
  - { label: "Extrabudgetary", href: "/secretariat/trust-funds/" }
  - { label: "Secretariat overview", href: "/secretariat/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "A/81/6, proposed programme budget for 2027 (2025 expenditure)", url: "https://documents.un.org/api/symbol/access?s=A/81/6(Introduction)&l=en&t=pdf" }
  - { label: "Audited schedules of individual trust funds", url: "https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds" }
  - { label: "Report of the Secretary-General on the Work of the Organization", url: "https://www.un.org/en/annualreport" }
uses: [extrabudgetary-definition, ceb-revenue-not-cash, trust-fund-schedules-scope]
owner: open-data
last_checked: 2026-12-16
status: current
---
Extrabudgetary money is the Secretariat’s money outside its regular and peacekeeping budgets, most of it voluntary. Each page counts it at a different step and with a different set of entities. For 2025:

- **UN System pages: {{ceb.2025.voluntary}}.** Voluntary revenue that the Secretariat recorded in its accounts in the year. Revenue can be recorded when an agreement is signed, before the money is used.
- **Extrabudgetary page: {{trust-funds.2025.expenditure}}.** Expenditure of the Secretariat’s individual trust funds, from their audited schedules.
- **Secretariat overview: {{overview.2025.extrabudgetary}}.** Extrabudgetary expenditure in the annual-report data, which also includes UNEP, UNODC, UN-Habitat and the International Trade Centre.
- **Programme budget: {{ppb.2025.extrabudgetary}}.** The extrabudgetary expenditure that the budget documents show for all budget sections. This includes {{ppb.2025.extrabudgetary-unhcr-unrwa-unwomen}} for UNHCR, UNRWA and UN Women, which the other three figures do not include.

For the Secretariat’s own trust funds, use the Extrabudgetary page. For a comparison with other UN organizations, use the UN System pages.
