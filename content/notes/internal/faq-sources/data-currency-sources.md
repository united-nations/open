---
id: data-currency-sources
kind: method
audience: internal
datasets: [ceb-finance, arwo, ppb, rb-honour-roll, rb-outstanding, pk-budget]
short: "Review sources for the question data-currency. Internal; never shown."
owner: open-data
last_checked: 2026-12-13
status: current
---
The public answer gives the CEB retrieval date and the dates of the honour roll and outstanding balances.

Sources and checks behind the public answer `data-currency` (round 3 review, 6 December 2026):

- public/data/ceb-source.json retrievedAt; ITC absent in entity-spending-2025.json.
- A/80/6 (Sect. 17) and (Sect. 25), table footnote a: 'the expenditures presented in this table and in subsequent tables are not final and may be subject to adjustments' ('not final' replaces 'provisional').
- Honour roll 10 November 2026: honour roll page. Balances 30 September 2026: UN Secretariat financial situation presentation (Under-Secretary-General for Management Strategy, Policy and Compliance, 7 October 2026).
- 13 December 2026: the answer now uses 2025 figures from scripts/faq-figures.mjs. The ITC sentence is replaced by a general coverage sentence that points to the notes published by CEB.
- 16 December 2026: CEB added ITC 2025 (20 November 2026); ITC is now in entity-spending-2025.json. The answer has no ITC sentence.
