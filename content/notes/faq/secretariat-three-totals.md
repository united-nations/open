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
short: "Each total answers a different question: Accounts compare the Secretariat with other organizations, Expenditure shows all its work, and Budget report shows the regular budget."
see:
  - { label: "UN Secretariat in the Organizations chart", href: "/system/organizations/#entity=UN%20Secretariat" }
  - { label: "Secretariat overview", href: "/secretariat/" }
  - { label: "Programme budget", href: "/secretariat/programme-budget/" }
sources:
  - { label: "CEB Financial Statistics", url: "https://unsceb.org/financial-statistics" }
  - { label: "A/80/6, proposed programme budget for 2026 (2024 expenditure)", url: "https://documents.un.org/api/symbol/access?s=A/80/6(Introduction)&l=en&t=pdf" }
  - { label: "A/81/408, budgetary and financial situation of the UN system, table 3, note (h)", url: "https://www.unsceb.org/assets/media/reports/report-3983-A81408-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2026.pdf" }
embed: secretariat-bridge
uses: [arwo-scope, ceb-accrual-basis, regular-budget-definition, un-dpo-definition]
owner: open-data
last_checked: 2026-12-06
status: current
---
Each total answers a different question. The three labels on the charts name the source. For 2024:

- **Accounts, {{ceb.2024.secretariat}} + {{ceb.2024.peacekeeping}}** (UN System pages): audited financial statements, reported by CEB in two parts, “UN Secretariat” and “Peacekeeping Operations”. Use them to compare the Secretariat with other organizations.
- **Expenditure, {{overview.2024.total}}** (Secretariat overview): all the expenditure in the data for the Secretary-General’s annual report. It covers the Secretariat and other bodies that it administers, such as the International Court of Justice and the Residual Mechanism for Criminal Tribunals.
- **Budget report, {{ppb.2024.regular-budget}}** (Programme budget page): regular-budget expenditure, from the budget document. It is gross: it includes the staff assessment, which goes back to Member States as a credit, and the regular-budget grants to other UN entities.

<!-- more -->

The two Accounts parts add up to {{ceb.2024.secretariat-both}}, which is {{bridge.2024.gap}} more than Expenditure. The steps below explain almost all of this gap:

- **Trust funds that CEB leaves out:** the multi-partner trust funds that the Secretariat controls, mainly the Peacebuilding Fund, also the common humanitarian funds and four small funds. Their money goes on to other UN organizations, which report it again, so CEB removes them to avoid counting it twice.
- **Accounting items that budgets do not count:** for example, staff benefit costs recorded before they are paid, donated rent, and credits returned to Member States.
- **Accounting basis to budget basis** for the regular budget.
- **Entities with their own financial statements** that the overview adds, such as UNEP and UNODC.
