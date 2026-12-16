---
id: extrabudgetary-four-figures-sources
kind: method
audience: internal
datasets: [ceb-finance, trust-funds, arwo, ppb]
short: "Review sources for the question extrabudgetary-four-figures. Internal; never shown."
owner: open-data
last_checked: 2026-12-16
status: current
---
The four figures use published page data directly. For 2024, use the two voluntary categories in entity-revenue, the trust-funds node in budget-trust-funds, the extrabudgetary records in secretariat-overview, and the whole node in budget-ppb. The earlier analysis below is internal.

Sources and checks behind the public answer `extrabudgetary-four-figures` (round 3 review, 6 December 2026):

- Round-1 figures, unchanged: internal notes reconciliation-2024-xb; budget-ppb-expenditure-2024.json whole node extrabudgetary 9,237,895,282 (A/80/6); UNHCR 4,941.3 + UNRWA 699.8 + UN-Women 627.3 = 6,268.4m (facts reviewer).
- ITC $125.3m: A/80/6 (Sect. 13), table 13.4 (2), '2024 expenditure 102 991.9' (thousands of SwF); para. 13.33 rate SwF 0.8220 = $1.00; 102,991.9 / 0.822 = 125,294. A/79/6 (Sect. 13) gives a 2024 estimate of 91,959.0, so the old data label 'budget_estimate'/'A/79/6' was wrong; the export now labels it 'converted_expenditure' with source 'A/80/6 (Sect. 13), table 13.4'. 16 December 2026 (owner decision B3): the rate is now 0.8758, the rate that A/80/6 applies to 2024 expenditure (footnote a: SwF 18,944,900 = $21,631,700), so ITC 2024 is $117.6m.
- Definition: the site's own definition (outside the regular and peacekeeping budgets). A/80/6 (Introduction) does not define the term; claim removed.
- 13 December 2026: the answer now uses 2025 figures from scripts/faq-figures.mjs. 2025: CEB voluntary $2.7bn, trust funds $3.1bn, overview extrabudgetary $4.6bn, A/81/6 extrabudgetary $8.4bn.
- 16 December 2026 (review D-02): the programme-budget line now names the UNHCR, UNRWA and UN-Women share ($5.2bn of $8.4bn, 62 per cent). CEB revenue, the trust fund schedules and the overview (regular-budget rows only) do not include their extrabudgetary resources; see unhcr-unrwa-unwomen-sources.
