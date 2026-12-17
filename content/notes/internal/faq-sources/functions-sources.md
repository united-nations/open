---
id: functions-sources
kind: method
audience: internal
datasets: [ceb-finance]
short: "Review sources for the function definitions (formerly the question functions). Internal; never shown."
owner: open-data
last_checked: 2026-12-13
status: current
---
The public answer keeps the four functions and amounts from function-expenses.json. Enabling functions are outside its scope.

Sources and checks behind the public answer `functions` (round 3 review, 6 December 2026):

- public/data/function-expenses.json, 2024: humanitarian 27.23bn, development 21.27bn, peace 8.75bn, global 8.79bn; total 66.04bn.
- CEB Data Standards for UN System-wide Reporting of Financial Data (https://unsceb.org/assets/media/pages/UN-Data-Standards-for-system-wide-reporting-of-financial-data.pdf), Standard II: four functions; definition of Global Agenda and Specialized Assistance ('address global and regional challenges without a direct link to development and humanitarian assistance, and peace operations, or ...'); 'Requirement to separately disclose the cost of enabling functions'; 'The mandatory reporting of Enabling Functions was introduced as of the 2024 data collection exercise (for reporting on 2023 data)'; 'Enabling functions exclude activities of country offices'.
- https://unsceb.org/statistics/expenses-by-enabling-functions (HTTP 200, 6 Dec 2026). Renamed from overhead-and-staff in round 3; staff removed in round 2.
- 13 December 2026: the answer now uses 2025 figures from scripts/faq-figures.mjs. 2025: humanitarian $25.1bn, development $22.5bn, peace $7.7bn, global $9.1bn (function-expenses.json; no ITC in 2025).
- 16 December 2026: CEB added ITC 2025 (20 November 2026); function-expenses.json includes ITC in 2025. The answer's figures follow from scripts/faq-figures.mjs.
