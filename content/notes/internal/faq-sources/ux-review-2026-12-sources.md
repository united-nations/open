---
id: ux-review-2026-12-sources
kind: method
audience: internal
datasets: [site, ceb-finance, ppb, rb-assessments, rb-honour-roll, rb-outstanding]
short: "Review sources for the FAQ answers expanded or added in the December 2026 user review. Internal; never shown."
owner: open-data
last_checked: 2026-12-16
status: current
---
Persona review (16 December 2026) found that several answers no longer answered their question. The expanded answers restore text from the round 3 review (before commit 81f8760, which shortened them), whose sources are in the `*-sources.md` file of each question, and add these claims:

- `assessment-scale`: 22 per cent maximum, 0.001 per cent minimum, 0.01 per cent maximum for least developed countries; debt-burden and low per-capita income adjustments. A/RES/79/249. Peacekeeping levels with a premium for permanent members of the Security Council and discounts by income: A/RES/79/250.
- `outstanding-over-100`: Article 19 of the Charter (paraphrased, not quoted).
- `budget-stages`: General Assembly adoption of the programme budget in December of the preceding year; amounts gross of staff assessment (see `secretariat-three-totals-sources`).
- `unep-habitat-unodc-itc`: programme budget sections 13 (ITC), 14 (Environment), 15 (Human settlements), 16 (International drug control, crime and terrorism prevention and criminal justice), A/81/6.
- `unhcr-unrwa-unwomen`: sections 17, 25, 26 (round 3 text).
- `extrabudgetary-four-figures`: the budget documents' extrabudgetary figure includes the voluntary resources of sections 17, 25 and 26 (round 3 text, `ppb.2024.xb.grant-entities`).
- `functions`: definitions paraphrase CEB Data Standards, Standard II.
- `funding-terms`: synonyms and the treatment of pooled and thematic funds as earmarked, CEB Data Standards, Standard IV.
- `overhead`: CEB enabling functions page (https://unsceb.org/statistics/expenses-by-enabling-functions), round 3 text of `functions-and-overhead`; the Locations data labels global enabling functions as part of “Global and Interregional” (CEB source label “Global - Enabling Function”).
- `other-sources-differ`: scope statements of OCHA FTS (https://fts.unocha.org) and UN Info (https://uninfo.org).
- `country-names`: wording follows the standard UN designations disclaimer and `map-boundaries`.
- `location-totals`, `data-currency`: figures and year ranges are read from the data files at build time (scripts/faq-figures.mjs).

Round 2 additions (16 December 2026):

- `earmarked-share`: shares computed at build time from `entity-revenue-{year}.json` `by_type` (scripts/faq-figures.mjs, `revenue.*`).
- `peacekeeping-payments`: describes what the peacekeeping contributors page (assessment circulars) and the Assessed Contributions page (CEB table 7 and assessment payments) show.
- `unattributed`: the reconciliation balances described in docs/methodology/ceb.md; 2011–2012 government detail unavailable per `revenue-coverage.json`.
- `revenue-vs-expenditure`: accrual recognition of revenue (`ceb-revenue-not-cash`, `ceb-accrual-basis`).
- `country-names`: Kosovo and Chinese Taipei notes as published by CEB (src/components/CebNotes.tsx).
- `outstanding-over-100`: Article 19 determination by the General Assembly on the Secretariat's report.
