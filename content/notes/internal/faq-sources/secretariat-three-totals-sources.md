---
id: secretariat-three-totals-sources
kind: method
audience: internal
datasets: [ceb-finance, arwo, ppb]
short: "Review sources for the question secretariat-three-totals. Internal; never shown."
owner: open-data
last_checked: 2026-12-16
status: current
---
The FAQ shows the three source measures. The reconciliation below is an internal record of the earlier review.

Sources and checks behind the public answer `secretariat-three-totals` (round 3 review, 6 December 2026):

- Accounts: entity-spending-2024.json UN Secretariat 7,600,990,348; Peacekeeping Operations 7,341,051,634; sum 14,942.0m (data/secretariat-ceb-bridge-2024.json at commit 6a3465b).
- Expenditure: secretariat-overview-2024.json meta.total 14,527,960,692. Includes ICJ 32.9m, IRMCT (MICT) 66.8m, ACABQ, BOA, JIU, ICSC and others (group 'other').
- Budget report: budget-ppb-expenditure-2024.json whole node, regular_budget 3,354,986,600 (A/80/6). Gross: includes section 36 staff assessment (facts reviewer: $302.7m) and grants.
- Bridge steps: data/secretariat-ceb-bridge-2024.json at commit 6a3465b with sources A/80/5 (Vol. I) note 24, segment information, statement V; A/79/5 (Vol. II) statement II and note 4.
- A/81/408 (CEB, budgetary and financial situation, 2026), table 3, note (h): 'United Nations total expenses excluded expenses pertaining to the multi-partner trust fund operations consolidated to the volume I financial statements to avoid double-counting of expenses.' Read 6 Dec 2026.
- Merged in round 3: the labels Accounts, Expenditure and Budget report (former chart-source-labels, now retired).
- 13 December 2026: the answer now uses 2025 figures from scripts/faq-figures.mjs. 2025: CEB UN Secretariat $7.44bn and Peacekeeping Operations $6.15bn, overview $13.68bn, A/81/6 regular budget $3.48bn.
- 16 December 2026 (review D-03): the overview line now says that the 2025 IRMCT assessed row (MICT, 60,964,000, data/un-secretariat-expenses-2025.csv:352) is the approved budget, A/80/505 table 10 (60 963.8 thousand, 2025 approved). The text assumes DECISION S1(a): 2025 peacekeeping and support-account rows replaced with printed 2024/25 expenditure.
- 16 December 2026 (review S3-06): A/81/5/Add.15, statement V, p. 46 prints the 2025 IRMCT actual expenditure (budget basis), 60,964 thousand. The row now cites it and the approved-budget sentence is removed.
