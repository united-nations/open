# Peacekeeping budgets and contributors

## Scope

The contributor export covers assessed contributions to the peacekeeping
mission accounts listed on the UN Committee on Contributions website for the completed
2022/23 through 2025/26 cycles. It does not infer contributions from the mission
budgets and it does not include voluntary or trust-fund contributions.

Source index:
[Committee on Contributions — Peacekeeping](https://www.un.org/en/ga/contributions/peacekeeping.shtml).
The 2025/26 Umoja statements, used for missions without an issued circular,
are on the
[Prior Peacekeeping Assessment Year](https://www.un.org/en/ga/contributions/prior.shtml)
index.

## Source structure

The 33 circulars of 2022/23–2024/25 are regular enough to parse, but they are not perfectly
consistent. Across the 122 tables, ordinary and additional assessment sections
normally contain the same 193 Member States and the same five fields:

- regular-budget scale rate;
- peacekeeping rate after application of the level scheme;
- gross assessment or credit;
- staff-assessment amount or credit; and
- net assessment or credit.

Credit tables use the same columns but can omit Member States whose credit is
zero. One recurring wrapped United Kingdom credit row also prints the monetary
values without repeating its two percentage columns. The parser treats omitted
credit rows as zero and requires every printed credit name to match the full
assessment-state set.

One source gap is present in `ST/ADM/SER.B/1044`: section E has no row for
Zimbabwe, although the printed section total (and its 100% rate total) includes
it. The exporter does not attribute the difference to Zimbabwe, because the
source does not print that amount. The difference stays a section balance
under `verification.unitemized_in_source`. Zimbabwe's UNFICYP mission entry
lists the section under `sections_without_row` and covers the other sections
only. The total of all Member States adds the balance, so it still equals the
printed totals. Generation fails when more than one row is missing or the
balance is not positive.

A second source defect is present in `ST/ADM/SER.B/1065`: section B prints the
United States peacekeeping rate as 27.8908 per cent, making the Member State
rates sum to 100.9416 per cent even though the printed total says 100.0000 per
cent. The United States gross credit of $2,715,387 implies the rate used was
26.9493 per cent, matching the other circulars. The exporter preserves the
printed rate as metadata, uses the printed dollar amount, and records the
discrepancy under `source_rate_anomalies`.

Two circulars print amounts on the wrong Member State. In
`ST/ADM/SER.B/1058` (2023/24), sections B (page 13) and C (page 18) shift eight
rows by one line between Tajikistan and Türkiye: each printed rate pair belongs
to the previous State in alphabetical order (the Thailand line carries the
rates of Tajikistan), the Tajikistan line carries the rates of Türkiye, and the
amounts follow the rates. In
`ST/ADM/SER.B/1064`, section C (page 18) swaps the Türkiye and Turkmenistan
rows. The exporter checks every row: the regular-budget rate must equal the
State's scale for that period and the rate pair must equal the State's pair in
the other sections. A row that fails stops the export unless it is in the
reviewed file `data/peacekeeping-source-corrections.json`. That file reassigns
the 18 shifted rows to the State whose rates they print, lists accepted rate
variants and the printed rate error in `ST/ADM/SER.B/1065`. Section and cycle
totals do not change. Each corrected mission entry carries
`source_corrections`, and the Member State's sidebar notes it.

The circulars are not one-table documents. A circular can contain ordinary half-year
assessments, a credit from an earlier unencumbered balance, and additional
assessments. The exporter treats these as signed ledger components: assessment
sections add and credit sections subtract.

The 2024/25 cycle also crosses two scale periods. Tables covering 2024 use the
2022–2024 rates, while tables covering 2025 use the 2025–2027 rates. The export
therefore does not assign one annual rate to a contributor. It aggregates the
actual amounts printed for each mission and retains the source document on each
mission amount.

For 2025/26 the Committee first published provisional Umoja statements, and
later the circulars ST/ADM/SER.B/1086–1095 (21 October 2026). The circulars
print the same Member State amounts as the statements. The exporter reads the
circular of every mission that the main index lists for 2025/26. For a mission
without an issued circular (UNSOH, ST/ADM/SER.B/1098), it reads the statement
PDFs from the prior assessment index: it collapses split mandate periods into
one mission total and retains every statement URL. In the 2025/26 circulars,
the Nauru name carries a footnote letter that lifts it above the line of its
figures, and the United Kingdom name wraps before "Ireland" in credit tables;
the parser joins those lines.

The 2025/26 mission set replaces the closed MINUSMA account with the United
Nations Support Office in Haiti (UNSOH), whose assessment begins on 1 October
2025. Statements covering 2025 and 2026 also use separate annual scale periods;
the export aggregates their printed dollar values rather than assigning a
single annual rate.

## Export

Run:

```bash
uv run python/14-export_peacekeeping_contributors.py
uv run python/99-generate_manifest.py
```

This produces `public/data/peacekeeping-contributors-{2022..2025}.json`, keyed
by the first year of the July–June cycle. Each file contains:

- total gross and net assessments for the covered mission accounts;
- one row for each Member State;
- the Member State's gross and net assessment by mission;
- source symbols and direct PDF URLs; and
- document-level validation and table-section metadata.

## Validation gates

Generation fails when:

- the assessment index does not expose the expected 11 missions for every
  target cycle;
- a document title does not match its mission and cycle;
- an assessment table has anything other than 193 unique Member States;
- a sparse credit table contains a name outside the full assessment-state set;
- a regular-budget rate column does not total 100 per cent;
- a peacekeeping-rate mismatch cannot be localized to a printed row whose
  dollar amount implies a different rate;
- Member State sets differ between sections or missions; or
- signed gross rows do not reproduce the source circular's section-I total.

For the 2025/26 Umoja statements (missions without an issued circular), the
equivalent final gate requires every
statement's 193 assessment rows (or sparse credit rows) to reproduce its printed
gross and net total. It also rejects duplicate assessment periods, disagreement
between a statement link and its printed document symbol, and drift in the
Member State set across split mandate periods.

All rate exceptions and rows derived from source totals are exposed in the
cycle-level `verification` object. The rightmost Member State value is used as
the net assessment. For the United
States, that printed row retains its share of staff-assessment credits reserved
for tax refunds. This is why the sum of contributor net amounts can exceed the
summary's net figure before the United States tax-credit reserve is added back.
`summary.net_before_us_tax_credit` holds that printed summary net in every
cycle. Generation fails when the row sum exceeds it by anything other than the
United States peacekeeping rate (within one percentage point) applied to the
printed staff assessment. Missions read from statements have no printed summary
net, so the field is null for them.

## Limitations

These files show what was assessed, not what was paid. Public financial-situation
presentations provide dated payment and arrears snapshots, while daily amounts
assessed, paid and owed are held in the restricted Umoja Contributions Portal.
Payment data should be integrated as a separate dated source rather than derived
as a difference from these circulars.

## Budget and performance reports

Figures come from [peacekeeping budget and performance reports](<https://research.un.org/en/docs/peacekeeping>) and General Assembly decisions. The totals cover the missions, support offices, service centres and support account in the consolidated UN budget tables. They include MINUSMA liquidation costs and the United Nations Support Office in Haiti in the periods in which they are reported. Financial years run from July to June.

The chart uses gross amounts and reports voluntary contributions in kind separately. Mission appropriations use the amounts for maintaining each mission. The prorated shares used to finance central support are counted in the corresponding support accounts. The 2025/26 approved total uses the final Haiti appropriation in place of the earlier commitment authority.

UNTSO and UNMOGIP are financed from the regular budget. For its 2025 peacekeeping records (July 2024 to June 2025), the Secretariat Overview uses the expenditure column of the 2024/25 performance reports in place of the budget allocations printed in the Annual Report compilation. The expenditure view here also follows the expenditure column of the performance reports.

## Assessment periods and mission totals

We combine mission-by-mission [UN peacekeeping assessment circulars](<https://www.un.org/en/ga/contributions/peacekeeping.shtml>), adding assessment sections and subtracting credits for earlier periods. The result is the net amount assessed to each Member State. Payments and arrears are separate measures. Source exceptions are identified in the affected Member State’s sidebar.
