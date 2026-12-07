# Funding Compact prototype research

Reviewed 25 November 2026. Route: `/system/funding-compact`, available in preview
and full profiles. The public profile excludes the route and its navigation.

## Sources and context

- [May 2024 Compact](https://unsdg.un.org/sites/default/files/2024-06/Funding%20compact_English.pdf)
  renews the agreement first launched in 2019. Member States commit to better
  funding while UNSDG entities commit to results, collaboration and efficiency.
- [DCO FAQs, June 2024](https://unsdg.un.org/sites/default/files/2024-06/FAQs%20-%202024%20Funding%20Compact_0.pdf)
  explain its voluntary nature, fewer commitments and higher ambitions than
  the 2019 version, and global/entity/country monitoring. Older Compact targets
  must not be retroactively applied to this framework.
- [Framework updated 26 May 2026](https://unsdg.un.org/sites/default/files/2026-06/SGR26-Annex-FundingCompactFramework_2026.pdf)
  supplies the baseline, latest observation, target and provider for every included
  measure. Notes ii–vii explain reporting deadlines, growth comparators, earmarking
  limitations, Peacebuilding Fund target composition and levy compliance.
- [Framework updated 28 April 2025](https://unsdg.un.org/sites/default/files/2025-05/SGR25-Annex-FundingCompactFramework-updated_28April2025_FINAL.pdf)
  supplies intermediate observations. Publication year is distinct from observation
  year. These are snapshots of reported observations across editions, not a
  recomputation of an annually revised statistical series.

The published framework was readable through web extraction. Direct downloads
from UNSDG returned HTTP 403 in this environment, so PDF binaries are not retained
and no automated extraction pipeline is claimed.

## Prototype data contract

`public/data/funding-compact.json` is the curated static source for the page:
31 numerical measures (including separately displayed paired populations),
84 dated observations. Every observation has its source edition; each indicator
has the framework baseline, latest value, target, provider and scope notes.
Baseline and target remain separate from observations. Undated baselines have
`year: null`. No values are derived from the portal's CEB or UN INFO totals.
The static collection does not create a year-indexed dataset or require a manifest
entry. Edit this file to correct or extend the collection and rerun the checks.

The three framework outcomes and the joint implementation group are preserved,
as are the commitment holders and commitment numbers. DESA surveys, qualitative
milestones, and measures with no current numeric observation are excluded.
No indicator is labelled "on track": only a descriptive baseline comparison is
shown. Reaching a target value is not evidence of sustained achievement.

Specific handling:

- Core growth: retain -7.7% (2022 vs 2021) as the published baseline, but chart only
  -25.7% (2023 vs 2022) and -19.5% (2024 vs 2022). Target is +20% vs 2022.
- Country pooled funds: current baseline is $325m in 2023. The 2025 edition also
  calls $193m its latest 2023 observation. Do not plot those as separate years.
- Levy compliance: replace the earlier 52% observation for 2024 with the newer
  41% observation for the same year.
- Pooled evaluations: baseline 10 covers 2022–2023 and is plotted at period end.
  The ambiguous preliminary breakdown in the 2025 edition is not plotted.
- Country-team configuration: baseline 83% has no stated year; don't invent one.
  Latest 100% covers ten assessed teams, not a census of all country teams.
- Reform reporting denominator changes from 20 entities in 2024 to 25 in 2025.
- Country-owned frameworks: baseline year unspecified; latest is a monitoring-round
  measure covering 27 entities and 44 partner countries, not an annual census.
- Peacebuilding: keep the published $500m target, disclosing that from 2025 it
  includes $50m in assessed contributions while the observation is voluntary.
- The May 2024 renewal is distinct from older 2022/2023 baselines. Charts mark
  2024, the indicator deadline and the 2028 monitoring end. Final publication is
  scheduled for Q2 2029; reviews are scheduled for 2026 and 2028.

## Related data and practical extensions

| Source | What is available | Treatment in this prototype |
| --- | --- | --- |
| [2026 Secretary-General funding report, A/81/75/Add.1–E/2026/61/Add.1](https://digitallibrary.un.org/record/4114681/files/A_81_75_Add.1--E_2026_61_Add.1-EN.pdf) and its [statistical annex landing page](https://ecosoc.un.org/en/what-we-do/oas-qcpr/quick-links/2026-secretary-generals-report-implementation-qcpr) | The report identifies detailed tables by entity, contributor, recipient country and financing type. | Promising source for longer development-specific CEB trends; annex landing page returned HTTP 403. No unverified file URL or inferred development filter is used. |
| [Multi-Partner Trust Fund Office pooled funding trends](https://mptf.undp.org/page/trends-pooled-funding) | 2016–2023 context, development pooled-funding shares, contributor and recipient detail. Its 2023 renewed-Compact share is 11.1%, matching the 2025 framework. It also explains that the 2019 definition produces a different share. | Confirms definition sensitivity. Portal already has 2016–2025 Gateway deposits, transfers and expenditure; these are a different portfolio and accounting measure. Do not substitute them for published Compact contributions. |
| [Resident Coordinator funding portal](https://unsdg.un.org/SPTF/where-the-funds-are-coming-from) | Funding streams, years, contributor records and export functionality; the public page also has a [public UNSDG mirror](https://undco-p-unsdg-webapp.azurewebsites.net/SPTF/where-the-funds-are-coming-from). | Useful next source for coordination finance, but receipts alone do not reproduce the annual budget gap or estimated levy compliance. |
| [UNDP structured funding dialogues](https://www.undp.org/funding/structured-funding-dialogues) | Entity-level progress reports and detailed financing documents. | Useful for a later entity drilldown; these are not global-system observations. |
| UN INFO, already present in the portal | Country project financing and results-framework detail. | Existing 127-country project exports do not establish global reporting/compliance percentages. Use the published framework values for now. |
| SDG 17.15.1 / GPEDC | Country-owned results-framework monitoring rounds. | Published aggregate retained, but no new country/provider ingestion or invented annual history. |

## Verification

- `node --test src/lib/tests/fundingCompact.test.mjs src/lib/tests/featureProfiles.test.mjs`
- `npm run typecheck`
- `npm run lint`
- `SITE_VARIANT=preview npm run build`
- `PORTAL_URL=... node tests/browser/funding-compact.mjs` against preview/full.

Browser checks exercise source/owner/search filters, exact observation tables,
revisions, growth comparators, individual goal years, retry behavior, console
errors, and horizontal overflow at desktop and mobile sizes. Screenshots support
review of shared control choices and viewport fit.
