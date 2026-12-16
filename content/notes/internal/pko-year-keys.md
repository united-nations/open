---
id: pko-year-keys
kind: method
audience: internal
datasets: [pk-budget, ceb-finance, arwo]
short: "Peacekeeping file keys differ. budget-pko-* and peacekeeping-contributors-* use the start year; budget-audited-pko-* and CEB UN-DPO use the end year."
uses: [fiscal-year-july-june]
owner: open-data
last_checked: 2026-12-06
status: current
---
Example: FY 2023/24 is `budget-pko-expenditure-2023.json` (6,187.0) and `budget-audited-pko-2024.json` (5,800.8, mission accounts only). The overview “2025” uses 2024/25 expenditure (A/80/643 table 25, A/80/631 table 2, A/80/590), after DECISION S1.

Defect: `budget-audited-pko-2025.json` is labelled “audited expenditure 2024/25”, but its 5,208.2 is the apportionment (for example MINURSO 68,791,100 matches the apportionment column of A/80/643). Report to S1.
