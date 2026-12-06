---
id: secretariat-three-totals
kind: faq
audience: public
group: which-number
rank: 1
question: "Why does the UN Secretariat have different figures on different pages?"
datasets: [ceb-finance, arwo, ppb]
charts: [entities-treemap, secretariat-overview, programme-budget]
aliases: [Secretariat total, which number, accounts, expenditure, budget report, regular budget, bridge, reconciliation]
short: "Each page answers a different question: the accounts compare the Secretariat with other organizations, the overview shows all its expenditure, and the budget page shows the regular budget."
see:
  - { label: "UN Secretariat in the Organizations chart", href: "/system/organizations/#entity=UN%20Secretariat" }
  - { label: "Secretariat overview", href: "/secretariat/" }
  - { label: "Programme budget", href: "/secretariat/programme-budget/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "A/80/6, proposed programme budget for 2026", url: "https://documents.un.org/api/symbol/access?s=A/80/6(Introduction)&l=en&t=pdf" }
embed: secretariat-bridge
uses: [arwo-scope, ceb-accrual-basis, regular-budget-definition, un-dpo-definition]
owner: open-data
last_checked: 2026-12-06
status: current
---
The figures measure different things, and each is correct for its purpose. For 2024:

- **Accounts: $7.6bn and $7.3bn** (UN System pages). Expenses from the audited financial statements, as two lines: “UN Secretariat” ($7.60bn) and “Peacekeeping Operations” ($7.34bn). Use them to compare the Secretariat with other UN organizations.
- **Expenditure: $14.5bn** (Secretariat overview). All that the Secretariat used in the year ($14.53bn): budget expenditure for the regular budget and peacekeeping, and financial-statement expenses for extrabudgetary money. It also includes UNEP, UNODC, UN-Habitat, the International Trade Centre and the Residual Mechanism for Criminal Tribunals, which have their own financial statements.
- **Budget report: $3.35bn** (Programme budget page). The regular budget only: the budget that the General Assembly approves and that Member States pay through assessments.

<!-- more -->

From the accounts to the expenditure figure, the main steps are: multi-partner trust funds that the accounts leave out; accounting items that budgets do not count (such as insurance claims, staff benefit costs that are recorded before they are paid, donated rent and credits returned to Member States); the change from accounting basis to budget basis; and the separate entities that the overview adds.
