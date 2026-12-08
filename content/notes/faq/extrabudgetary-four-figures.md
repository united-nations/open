---
id: extrabudgetary-four-figures
kind: faq
audience: public
group: which-number
rank: 3
question: "Why do the extrabudgetary totals of the Secretariat differ between pages?"
datasets: [ceb-finance, trust-funds, arwo, ppb]
charts: [secretariat-overview, programme-budget, trust-funds]
aliases: [extrabudgetary, voluntary, trust funds, which number, Trust fund accounts]
short: "Each page measures the Secretariat’s money outside its assessed budgets at a different step: revenue, trust-fund expenditure, the overview with more entities, or the budget document."
see:
  - { label: "Extrabudgetary", href: "/secretariat/trust-funds/" }
  - { label: "Secretariat overview", href: "/secretariat/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "A/80/6, proposed programme budget for 2026 (2024 expenditure)", url: "https://documents.un.org/api/symbol/access?s=A/80/6(Introduction)&l=en&t=pdf" }
uses: [extrabudgetary-definition, ceb-revenue-not-cash, trust-fund-schedules-scope, itc-estimate]
owner: open-data
last_checked: 2026-12-06
status: current
---
Each page measures extrabudgetary money (the Secretariat’s money outside its regular and peacekeeping budgets, mostly voluntary) at a different step. For 2024:

- **Accounts, {{bridge.2024.xb.accounts}}** (UN System pages): revenue that the Secretariat recorded in the year.
- **Trust fund accounts, {{bridge.2024.xb.trust-funds}}** (Extrabudgetary page): expenditure of the Secretariat’s trust funds, from their audited schedules.
- **Expenditure, {{bridge.2024.xb.expenditure}}** (Secretariat overview): the same trust funds plus UNEP, UNODC, UN-Habitat and the International Trade Centre.
- **Budget report, {{ppb.2024.extrabudgetary}}** (Programme budget page): the budget document’s figure, which also includes {{ppb.2024.xb.grant-entities}} for UNHCR, UNRWA and UN-Women.

<!-- more -->

The four entities add {{overview.2024.xb.separate}} in the overview: UNEP {{overview.2024.xb.unep}}, UNODC {{overview.2024.xb.unodc}}, UN-Habitat {{overview.2024.xb.un-habitat}} and the International Trade Centre {{overview.2024.xb.itc}}. The International Trade Centre amount is its 2024 expenditure as the budget document reports it in Swiss francs, converted at the budget exchange rate. The budget document’s figure does not include the Central Emergency Response Fund and the pooled funds.
