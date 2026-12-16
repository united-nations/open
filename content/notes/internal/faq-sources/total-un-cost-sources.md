---
id: total-un-cost-sources
kind: method
audience: internal
datasets: [ceb-finance]
short: "Review sources for the question total-un-cost. Internal; never shown."
owner: open-data
last_checked: 2026-12-16
status: current
---
The public answer gives the gross totals, the 2025 coverage note and CEB’s treatment of transfers.

Sources and checks behind the public answer `total-un-cost` (round 3 review, 6 December 2026):

- public/data/entity-spending-2024.json: 48 lines, sum 66.04bn; 2025: 47 lines, 64.40bn, no ITC.
- CEB Financial Statistics page: figures are 'without adjustments for revenue and/or expenses associated with transfers of funding between UN organizations'. CEB does not publish a net total (wording changed from 'there is no official net total').
- CEB Data Standards for UN System-wide Reporting of Financial Data (https://unsceb.org/assets/media/pages/UN-Data-Standards-for-system-wide-reporting-of-financial-data.pdf), Appendix 1: UN Secretariat (34) and DPO (41) lines; UNEP, UNODC, UN-Habitat separate entities.
- 13 December 2026: the answer now uses 2025 figures from scripts/faq-figures.mjs. 2025 total $64.4bn (47 organizations). The ITC sentence is replaced by a general coverage sentence.
- 16 December 2026: CEB added ITC 2025 (20 November 2026). entity-spending-2025.json: 48 lines, 64.58bn; the answer's figure follows from scripts/faq-figures.mjs.
