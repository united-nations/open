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

- **Accounts, $7.60bn + $7.34bn** (UN System pages): audited financial statements, reported by CEB in two parts, “UN Secretariat” and “Peacekeeping Operations”. Use them to compare the Secretariat with other organizations.
- **Expenditure, $14.53bn** (Secretariat overview): all the expenditure in the data for the Secretary-General’s annual report. It covers the Secretariat and other bodies that it administers, such as the International Court of Justice and the Residual Mechanism for Criminal Tribunals.
- **Budget report, $3.35bn** (Programme budget page): regular-budget expenditure, from the budget document.

<!-- more -->

The two Accounts parts add up to $14.94bn, near the $14.53bn of Expenditure but not equal. The main steps between them: multi-partner trust funds that CEB removes from its figure to avoid double counting; accounting items that budgets do not count (such as staff benefit costs recorded before they are paid and donated rent); the change from accounting basis to budget basis for the regular budget and peacekeeping; and the entities with their own financial statements that the overview adds, such as UNEP and UNODC. The Budget report figure is gross: it includes the staff assessment, which goes back to Member States as a credit, and the regular-budget grants to other UN entities.
