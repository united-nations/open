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
short: "The four figures cover voluntary revenue, trust fund expenditure, extrabudgetary expenditure in the overview and expenditure in the programme budget documents."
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
The pages use different measures. For 2025:

- **UN System pages.** CEB reports {{ceb.2025.voluntary}} in voluntary revenue for the UN Secretariat.
- **Extrabudgetary page.** The audited trust fund schedules show {{trust-funds.2025.expenditure}} in expenditure.
- **Secretariat overview.** The annual report data shows {{overview.2025.extrabudgetary}} in extrabudgetary expenditure.
- **Programme budget.** The budget documents show {{ppb.2025.extrabudgetary}} in extrabudgetary expenditure. This includes {{ppb.2025.extrabudgetary-unhcr-unrwa-unwomen}} for UNHCR, UNRWA and UN-Women, which the other three figures do not include.
