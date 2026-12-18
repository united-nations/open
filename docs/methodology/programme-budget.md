# Programme budget and regular-budget contributors

The `/secretariat` contributor treemap covers Member State assessments for the
United Nations regular budget. It does not combine regular-budget assessments
with other assessed or extrabudgetary contributions.

## Sources and grain

One exported file is produced for each calendar year from 2019 onward, with one
row per Member State.

- **Assessment amount:** the annual `ST/ADM/SER.B/*` assessment circular, a UN
  Secretariat document, linked from the Committee on Contributions' [regular budget and working capital fund
  page](https://www.un.org/en/ga/contributions/budget.shtml). These circulars
  publish the complete table of assessment rates and net/total contributions for
  all 193 Member States.
- **Payment status and date:** the Committee's current and
  [previous honour rolls](https://www.un.org/en/ga/contributions/previous_honourrolls.shtml).
  Section I identifies states that paid in full within the published 30-day due
  period; section II identifies states that paid in full later.
- **Rate validation:** the Committee's historical [scale of
  assessments](https://www.un.org/en/ga/contributions/scale.shtml) data file.

The treemap uses the annual assessment circular amount for every tile. Honour
roll amounts are checked against that amount but are not used as a substitute.
Two reviewed discrepancies illustrate why: the 2022
honour roll gives Turkmenistan as $967,707 while `ST/ADM/SER.B/1038` gives
$976,707, and an earlier 2026 honour-roll snapshot gives Malaysia as $10,371,474
while `ST/ADM/SER.B/1096` gives $10,371,574. The 10 November 2026 source snapshot
retained in the regression fixtures agrees with the circular for Malaysia.
The exporter records discrepancies for each accepted snapshot in the JSON
metadata; a validated refresh may resolve a previously recorded difference.

For 2019–2024 the displayed amount is the circular's `Net contributions`
column. From 2025 it is `Total contributions`, the same amount described as the
net assessment on the honour roll. That total includes the Peacebuilding Fund
portion assessed in the regular-budget circular.

## Payment-status interpretation

Each Member State has one of three statuses:

- `paid_on_time`: listed in honour-roll section I;
- `paid_late`: listed in section II;
- `not_paid_in_full`: absent from both sections as of the honour roll's stated
  snapshot date.

`not_paid_in_full` does not mean that no payment was made. The public honour
roll does not distinguish partial payment from no payment, so the interface uses
the more precise “Not listed as paid in full” wording and displays the source's
`as_of` date.

Historical honour rolls are late-December snapshots. The current-year page is
updated during the year. Its payment status is refreshed by the nightly workflow
described below; the interface continues to show the source's snapshot date.

## Nightly honour-roll refresh

`.github/workflows/nextjs.yml` fetches the current official honour roll at
**04:23 and 07:23 UTC** every night (23:23/02:23 EST, 00:23/03:23 EDT). The
second run provides another opportunity after a source, runner or deployment
failure. GitHub cron is best effort and can be delayed or dropped; the two
off-hour schedules reduce that risk. A successful no-change run makes an empty
keepalive commit only if the latest repository commit is at least 30 days old,
preventing GitHub's 60-day inactivity shutdown without changing website data.

The sync uses `python/sync_honour_roll.py`. It refreshes only the calendar year's
payment statuses, payment dates, source `as_of` date and reconciliation counts in
`public/data/regular-budget-contributors-{year}.json`. The approved annual
assessment roster, amounts, rates and PDF citations remain the controls.
Historical files and the manifest are not regenerated. At year rollover the
run fails until the new year's circular has been independently validated and its
assessment export and manifest coverage have been reviewed and added.

Before any published file is written, validation requires:

- a complete, internally reconciled 193-state baseline, including printed dollar
  controls, rates totalling 100%, payment counts and known source discrepancies;
- one identifiable payment table, recognized headings/columns, consecutive row
  numbers and exact counts for the complete list and each payment section;
- no nonblank unrecognized rows, unknown/duplicate states, malformed amounts or
  missing/invalid dates; payment dates must agree with the year, source snapshot
  and the section's due-date rule;
- a source date in the current year that is neither future-dated nor earlier than
  the accepted snapshot, with the same due date;
- no disappearance or revision of a previously published payment and no new
  payment backdated before the previous snapshot; and
- no new or changed assessment-amount discrepancy. An existing disclosed typo
  may persist unchanged or resolve to the circular's exact amount. Other
  corrections require source review rather than a relaxed validation rule.

HTTP requests have bounded timeouts, transient-error retries and a response-size
limit. HTTP errors, unexpected redirects, access-denied HTML, layout changes or
failed validations return a nonzero exit status; no cached fallback is published.
Unchanged financial content does not rewrite the JSON, evidence or its dates.
An unchanged old source snapshot is valid: the honour roll need not publish a new
snapshot every day, and a fetch date must not be presented as a fresh data date.

After validation the workflow builds the production site with the candidate data
and runs the existing export checks. Only then does it commit the current-year
JSON and the exact accepted source HTML at
`data/honour-roll/honourroll-{year}.html`. The JSON records the HTML's SHA-256 and
its separate `retrieved_at` timestamp; Git history retains earlier accepted HTML.
Git attributes preserve the raw HTML bytes across checkouts so line-ending
normalization cannot invalidate those hashes.
The workflow stages only these two files. A concurrent update to `main`, an
unexpected tracked-file change or a rejected fast-forward push fails the run;
it never rebases the candidate onto an untested baseline. The same workflow
deploys the built artifact, because a `GITHUB_TOKEN` commit does not trigger a
second push workflow. All deployments share the existing `pages` concurrency
group. A validation or build failure leaves the repository data and live site
unchanged; a deployment failure leaves the previous live site in place and the
next run retries deployment even if the financial data has not changed.

Every failed production sync/build/deployment raises an Actions error and opens
an issue titled **[data sync] Honour-roll refresh failed**, or comments on the
existing incident. It closes only after a successful sync, build and deployment.
Source HTML, the baseline, candidate, report and error diagnostics (when available)
are uploaded as a 90-day run artifact. The issue job uses `issues: write`;
automatic commits use `contents: write`. No personal access token is needed.
Repository rules must allow the Actions bot to fast-forward the data commit, and
Issues must be enabled. A permissions error fails visibly rather than bypassing
the rule. Maintainers should subscribe to Issues and Actions notifications for
this repository so the incident reaches them.

To exercise the actual fetch and production build on GitHub, run **Deploy Next.js
site to Pages** manually with **sync_honour_roll = true** and **dry_run = true**.
This writes only to the disposable runner checkout and uploads diagnostics; it
does not commit, deploy or send an incident notification. After merging, run it
once on `main` with sync enabled and dry run disabled to verify the repository's
write and Pages permissions. The schedules run only from the default branch.

Local read-only source validation:

```bash
uv run --frozen python python/sync_honour_roll.py --check --diagnostics-dir /tmp/honour-roll-check
```

Regression checks (also run by `honour-roll-tests.yml` on relevant pull requests,
and before each nightly fetch):

```bash
uv run --frozen python -m unittest discover -s python/tests -p 'test_honour_roll*.py' -v
node --test scripts/tests/honour-roll-alert.test.mjs
```

These use a frozen official HTML snapshot, adversarial source mutations,
byte-and-timestamp preservation checks, disposable local Git remotes (including
concurrent updates and rejected pushes), and mocked incident notifications.
`honour-roll-tests.yml` also runs actionlint against the workflow definitions.

GitHub behavior references: [scheduled events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
and [workflow triggers using GITHUB_TOKEN](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow).

## Other sources considered

The Umoja [Member States' Contributions Portal](https://umoja.un.org/news/launch-new-umoja-contributions-portal)
is described as containing daily amounts assessed, paid and owed. It is a
Member State service rather than a stable public download used by this static
site. The Committee's public status-of-contributions archive is useful for older
historical research but does not provide a comparable current machine-readable
series. The annual circulars and honour rolls are therefore the strongest
reproducible public sources for this view.

## Outstanding contributions (autumn snapshots)

The `regularBudgetOutstanding` feature flag controls the outstanding-balance
section, its sidebar history and additional years, section headings, and related
introductory/source/methodology text. It is disabled in the public profile and
enabled in the public and extended profiles. The extraction and source data remain available for future use.

`python/24-export_regular_budget_outstanding.py` runs after step 13 and produces
`regular-budget-outstanding-{year}.json` for 2018–2026. Regenerate the manifest
after adding coverage. `data/regular-budget-outstanding/observations.csv` retains
the normalized observations and source locations; each JSON retains the source
SHA-256. Download caches in that directory's `raw/` subdirectory are ignored.

The sources are the October presentations on the financial situation of the UN, given by the Under-Secretary-General for Management (2018) and for Management Strategy, Policy and Compliance (2019–2026), and linked from
https://www.un.org/en/ga/contributions/financial.shtml. Cutoffs are 4 October 2019,
8 October 2021, and 30 September otherwise. The 2019 PowerPoint's embedded
`Microsoft_Excel_Worksheet2.xlsx`, `Table4`, backs slide 6. Other sheets contain
stale April 2018 observations: they must not be attributed to October 2019.
Amounts from that embedded table are rounded to whole dollars to match the published tables.
Later PDFs are parsed from the complete debtor slide (PDF page 6 in 2020,
page 8 in 2021–2026). Footnotes recording payments after the cutoff do not alter
the snapshot balance.

The exporter validates all country identities against the same-year assessment
roster, the complete debtor count, positive listed balances, and the headline
total at its published precision. The 2021 source has a reviewed discrepancy:
63 printed country balances total $1,254,267,798, versus the $1,255m headline.
Both amounts and the discrepancy are retained. The overall headline and trend
use the printed total at its published precision. The country figures and
filtered totals use the published debtor list. The 2018 country
sum is $1,087,671,796, two dollars above the headline after rounding each country;
the 2019 and 2020 sums differ from their precise headlines by one dollar.

All 193 States are exported. A zero outstanding amount is the complement of
the validated complete debtor list at that same cutoff, with explicit
`complete_list_complement` provenance. It is not inferred from a later honour
roll, and does not assert the absence of an account credit. A missing snapshot
or country is unavailable, not zero.

The page adds an outstanding-balance treemap and sortable table, country-filtered
annual line comparison (one line per selected country, defaulting to all Member
States), and a shared sidebar history. The sidebar retains its compact bar history.
The total can remain selected alongside individual countries. Each is an independent
series; the total and country balances are never added together.
Share of reported total uses the printed total for the snapshot, including when
the treemap or table is searched. Country shares may sum to slightly more or
less than 100%. Balance / annual assessment uses the same-year
circular amount, including the Peacebuilding Fund portion from 2025. It may exceed
100% and is not a current-year payment-completion measure. Changes compare the
immediately preceding calendar year's snapshot; percentage changes from zero are
undefined (a positive balance is labelled new). No balance is treated as a flow,
summed across years, or interpreted as cash paid.

### Estimate by assessment year

`python/30-export_regular_budget_vintage_estimate.py` runs after steps 13 and 24
and writes `regular-budget-vintage-estimate.json` (`estimate: true`). It is an
estimate, not a published table. For each State it chains the autumn balances
2018–2026 with the annual assessments. The amount settled (payments and credits)
between two snapshots is the previous balance plus the new assessment minus the
new balance; it is applied to the oldest open assessment year first (financial
regulation 3.6). Assessments before 2019 are not in the data, so the 2018
balance stays one "2018 or earlier" bucket. The years add up to each State
balance by construction. The exporter raises when a list total differs from the
published headline by more than its stated tolerance (the reviewed 2021
difference, which has a reconciliation note, is recorded in `meta.checks`), when
a balance rises by more than the new assessment, or when the honour roll
contradicts the estimate: paid in full by the cutoff but a balance remains; no
balance but not paid in full; or year Y paid in full after the Y cutoff while
any year up to Y is still open at the Y+1 cutoff. Snapshots are at 30
September, so the newest year includes amounts that are due but often paid in
October–December; it is not arrears. Somalia and Sao Tome and Principe carry a
payment-plan note (A/80/11, A/81/11). Assumptions are in the file's `meta`. The
outstanding view shows it as a stacked chart labelled "Estimate", with the line
"Estimate made by this site with the oldest-first rule. The UN does not publish
this split."

### Peacekeeping payment status (partial, data only)

`python/31-extract_peacekeeping_payment_status.py` writes
`peacekeeping-payment-status-{2020..2026}.json` from the same October
presentations (PDF decks; the 2018–2019 PowerPoint decks are not covered). Each
file keeps the fully paid list (count checked against the slide title), the
named largest debtors with "Other Member States" and the total (checked within
$2m rounding), and per-mission unpaid amounts for prior and current periods
(rows, subtotal and total checked). The amount owed by a State inside "Other
Member States" is not published and is not estimated. The files are not shown
on the site yet.

### Earlier historical coverage investigated

The [October 2018 presentation](https://www.un.org/en/ga/contributions/Presentation%20October%202018.pptx)
contains a complete 52-country debtor table at 30 September 2018 (Chart 6).
Slide 7 links `ppt/embeddings/oleObject3.bin`; its OLE `Package` is an XLSX
whose `Table4` sums to $1,087,671,794.26, matching the rounded published total.
Other sheets contain stale April 2018 data. This source is included in the
2018–2026 export. Membership was unchanged between 2018 and 2019, so the exporter
uses the 2019 assessment file only as a canonical country roster for 2018.
Assessment amounts and honour-roll status remain unavailable for 2018; no later
financial observations are substituted. Balance / assessment therefore shows as
unavailable for 2018, while 2019 changes now compare with the 2018 snapshot.

The inspected 2011–2017 autumn presentations do not contain complete country
debt tables: leading debtors are shown alongside aggregated other countries.
Do not infer individual balances from those aggregates.

Separate complete 30 September country ledgers were verified for 2003–2010,
in Annex II of [ST/ADM/SER.B/610](https://docs.un.org/en/ST/ADM/SER.B/610),
[/635](https://docs.un.org/en/ST/ADM/SER.B/635),
[/666](https://docs.un.org/en/ST/ADM/SER.B/666),
[/699](https://docs.un.org/en/ST/ADM/SER.B/699),
[/717](https://docs.un.org/en/ST/ADM/SER.B/717),
[/754](https://docs.un.org/en/ST/ADM/SER.B/754),
[/788](https://docs.un.org/en/ST/ADM/SER.B/788), and
[/821](https://docs.un.org/en/ST/ADM/SER.B/821), respectively.
These require a separate extraction and reconciliation before publication.
Use the current-Member-State subtotal, keeping former Yugoslavia liabilities
separate; respect historical membership rather than manufacturing 193 rows.
Preserve signed account credits, and distinguish collections/adjustments from
cash payments. A scanned country ledger also exists for 30 September 1990 in
[A/C.5/45/17, Annex III](https://digitallibrary.un.org/record/99792/files/A_C.5_45_17-EN.pdf)
(pages 16–19), but does not establish continuous coverage back to that year.

## Assessment validation

`python/13-export_regular_budget_contributors.py` fails rather than publishing
partial data unless all of the following hold:

- the assessment circular contains 193 unique Member States;
- assessment rates total 100 percent and match the historical scale of assessments;
- every honour-roll state matches an assessed Member State;
- the number of honour-roll rows matches the total stated on the page; and
- payment dates and annual source metadata parse successfully.

## Programme budget stages and sources

The [proposed programme budget documents](<https://www.un.org/en/ga/fifth/81/ppb2027.shtml>) set out the Secretary-General’s proposals by budget section and programme. They also report approved budgets and expenditure for earlier years. We extract these tables to show proposed and approved regular budgets, and reported expenditure by funding source.

Other assessed and extrabudgetary resources are shown for context and are outside the programme budget itself. Proposed figures use the selected PPB edition; approved figures use the following edition; expenditure uses the edition two years later. Amounts without a source-evidenced entity placement remain under their published budget section.

Extrabudgetary expenditure on this page comes from those budget tables. Some figures are published before the financial statements are final. A footnote to the resource tables says that the expenditure is not final in 13 sections of the [2026 documents](<https://www.un.org/en/ga/fifth/80/ppb2026.shtml>) for 2024 (Sections 6, 14, 17, 19, 20, 21, 22, 25, 27, 29D, 29E, 29F and 30) and in 12 sections of the [2027 documents](<https://www.un.org/en/ga/fifth/81/ppb2027.shtml>) for 2025 (Sections 4, 6, 10, 11, 12, 13, 19, 20, 21, 25, 27 and 30). Coverage and accounting treatment differ from the fund accounts on the Extrabudgetary page and the compilation used in the Overview.

### Reviewed source corrections

The budget release is never edited. `python/budget_source_exceptions.py` applies a short list of reviewed exceptions during the export; each one checks the printed evidence and stops the export if the release changes:

- Printed subtotals that differ from the sum of their printed rows show the printed value; every node keeps what the document prints, and the citation links to it. There is no special note. The build lists each case (`REVIEWED_SUBTOTAL_ERRORS` and `REVIEWED_SOURCE_DIFFERENCES`: section 29G proposed 2022, section 29D proposed 2025, section 5 proposed 2027, the Corr.1 section 24 programme of work proposed 2025, section 1 approved 2024, and the 2027 programme-of-work subtotals of sections 11, 29E and 30) and stops when a case changes or a new one appears. Where the printed Total above such a subtotal agrees with the rows, the generated roll-ups above keep the sum of the rows.
- A/76/6 (Sect. 8), table 8.32: the header of the 2022 estimate column says 2021. Table 8.34 (page 57) and the adjacent headers give 2022; the column is read as 2022, and the citation keeps the printed header (`correct_ola_year`).
- Section 8, approved 2019 and proposed 2020: the exported section total is the Office of Legal Affairs table total only. The section shows the sum of its three units (basis `derived`), with a note on the printed totals.
- Section 31, proposed 2021: the grant tables print the United Nations share only before recosting; the values after recosting come from annex table A.1 of A/75/6 (Sect. 31), pages 42–43.
- Reviewed physical PDF pages of citations in A/81/6 (Sect. 1).
- A/80/6 (Sect. 8), page 76, table (2) Extrabudgetary of the International, Impartial and Independent Mechanism: the 2024 expenditure of the programme of work is printed as “6 582.27”. The table has one row; its “Subtotal, 2” prints 6 582.7, and “Total (1+2)” prints 21 712.5 = 15 129.8 + 6 582.7. The cell is read as 6,582.7 thousand (`data/ppb-reviewed-value-corrections.json`, `apply_reviewed_value_corrections`). The export stops when the released cell no longer prints the reviewed value. The citation keeps the printed text (`reviewedCorrection`).
- A/75/6 (2019 expenditure, 2020 approved, 2021 proposed): the release gives each special political mission its own budget unit. As in the later editions, the missions are grouped under one “Special political missions” unit, as A/75/6 (Sect. 3)/Add.1 groups them (table 4: clusters I–III, UNAMA, UNAMI and the Regional Service Centre provision; table 5: the missions of each cluster). No amount changes. In the approved and proposed files each mission, cluster subtotal and the total must equal table 5; the 2019 missions must add to table 7 (`group_a75_special_political_missions`).
- Section 8: the amount that the section document does not itemize is named after the special courts. A footnote to the post table of each Sect. 8 document names them: the Extraordinary Chambers in the Courts of Cambodia and the Residual Special Court for Sierra Leone (2019, 2020 and 2024 expenditure), with the Special Tribunal for Lebanon for 2021–2023 expenditure, and the Tribunal’s appropriation in the 2022 and 2023 approved budgets. For 2020 expenditure the A/76/6 (Sect. 8) footnote names three courts, but it is about the 2022 resources; General Assembly resolution 74/263 (sections V and VI) approves 2020 subventions only for the two courts, so the 2020 row cites the resolution. The expenditure row has the id of the combined row of the 2025 file, so that its trend continues (`SECTION8_NOT_ITEMIZED`).
- Tiles show one short name for each entity in every edition, the same as on the other Secretariat pages (`entity_short_names` in `data/secretariat-taxonomies.json`): OSRSG-CAAC, OSRSG-SVC and OSRSG-VAC (the 2021–2025 and 2027 entity data give SRSG-CAAC, SRSG-SVC and SRSG-VAC), OVRA (2026: VRA), OSESG-Syria (OSESG-SYRIA) and UN Women (UN-Women, except 2026; `REVIEWED_ENTITY_ACRONYMS`). The Ethics Office, the Committee on Contributions and the Youth Office have no acronym; their tiles show the full name (the entity data give UNEO, CoC and UN Youth). Only the tile caption changes; the node labels and the citations keep the printed labels.
- Proposed 2027: from 2027 the General Assembly decided not to recost the proposed programme budget, and the 2027 estimate includes the changed prices and standard costs (A/81/6 (Introduction), paragraphs 14 (g) and 16 (b)). The 2027 file is labelled “Proposed regular budget”, not “before recosting”; the 2022–2026 files remain before recosting and the 2021 file after recosting.

The detail panel shows the note of each corrected row (for the year header and section 31, the corrected source reference). For the A/80/6 (Sect. 8) value, the panel links to the source page and shows the corrected amount; it does not show the printed value. The download gives the notes in the column `notes` for the years that it covers.

### Entities with separate budgets

The programme-budget documents also cover UNHCR, UNRWA, UN-Women, UNEP, UN-Habitat and UNODC. These entities publish their own financial statements and receive regular-budget allocations for specified work. In the [UN accounts, Volume I, Note 1](<https://documents.un.org/doc/undoc/gen/n24/219/52/pdf/n2421952.pdf#page=243>), these allocations are recorded as grants. Their wider operations, largely financed by voluntary contributions, are also described in the programme-budget documents. The extrabudgetary columns therefore extend beyond departments and offices financed through the regular budget.

- [UNHCR](<https://docs.un.org/en/A/80/6(Sect.25)>): its 1950 statute provides for administrative expenses to be met from the UN budget; its operational programme has its own budget approved by the UNHCR Executive Committee.

- [UNRWA](<https://www.un.org/unispal/document/auto-insert-184638/>): regular-budget support began with the decision to fund international-staff salaries from 1975. Its programme is financed mainly through voluntary contributions.

- [UN-Women](<https://docs.un.org/en/A/RES/64/289>): the regular budget supports its normative intergovernmental work; voluntary funding supports its operational work under its Executive Board.

- [ITC](<https://docs.un.org/en/A/80/6(Sect.13)>): its regular budget is financed equally by the UN and WTO. Its tables show the joint budget and extrabudgetary resources in Swiss francs.

Charts, shares, totals and trends use USD equivalents. ITC extrabudgetary expenditure printed in Swiss francs is divided by the rate that the same budget document applies to that year’s expenditure. A footnote to the ITC resource table gives the United Nations share of the year’s expenditure in Swiss francs and its US-dollar equivalent; the rate is their ratio, rounded to four decimals. For example, [A/81/6 (Sect. 13), table 13.5, footnote a](<https://documents.un.org/api/symbol/access?s=A%2F81%2F6%20%28Sect.%2013%29&l=en&t=pdf#page=12>) gives SwF 18,725,200 equal to $22,500,100 for 2025, a rate of CHF 0.8322 per USD, so the 2025 extrabudgetary expenditure of CHF 109,410,100 becomes USD 131,470,920. The reviewed rates and their citations are in `data/itc-chf-expenditure-rates.json`; the same rates apply on the Secretariat overview. A year for which the budget document prints no such pair would use the UN budget rate of the following year (`data/un-chf-budget-rates.json`); no displayed year needs this today. The converted figures are USD equivalents, rather than transaction-date USD expenditure. Original CHF amounts, the rate and source citations remain in the details. The USD UN grant is retained separately; we do not add the joint CHF regular budget or the WTO share.

## Assessment circulars, payments and reporting dates

Assessments come from [UN regular-budget assessment circulars](<https://www.un.org/en/ga/contributions/budget.shtml>); paid-in-full status and dates come from the [regular-budget honour roll](<https://www.un.org/en/ga/contributions/honourroll.shtml>). We match Member States across the two sources and use the circular’s assessment amount. From 2025, that amount includes the Peacebuilding Fund portion assessed in the regular-budget circular.

The payment timeline records a State’s full assessment on the date it appears as paid in full. The honour roll identifies full settlement; States absent from it can have made partial payments. Its reporting date is shown with the data.

Outstanding balances come from complete autumn debtor lists in the [UN financial situation presentations](<https://www.un.org/en/ga/contributions/financial.shtml>) and include earlier years’ arrears. A State absent from a validated complete list is recorded with a zero balance for that snapshot. Other missing observations remain unavailable.

Changes compare consecutive snapshots at their stated dates. Balance divided by annual assessment compares accumulated debt with that year’s assessment and can exceed 100%. Assessment and honour-roll coverage begins in 2019; the 2018 balance has no corresponding assessment ratio.

The overall total and trend are calculated from the amounts printed in the UN presentations. Displayed figures are rounded for readability. Filtered totals add the matching country balances. Shares use the printed total and may add up to slightly more or less than 100%. The autumn balance snapshot is independent of the honour roll’s later reporting date.

In 2021, the 63 country balances add to $1,254,267,798. The [UN presentation](<https://www.un.org/en/ga/contributions/Presentation%20October%202021.pdf#page=8>) reports $1,255,000,000, a difference of $732,202.
