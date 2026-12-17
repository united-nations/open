# Schedule of Individual Trust Funds extraction

**Status:** production extraction, validation, audited-entity crosswalk,
frontend exports, and Secretariat entity/contributor views implemented.

The pipeline retrieves the English annual *Schedule of Individual Trust Funds*
records discovered through the UN Digital Library. The 2020 document is absent
from that exact-title search, so it is registered from its
[official Documents System landing page](https://docs.un.org/en/%28DMSPC%2FOPPFB%29%20FINANCIAL%20STATEMENTS%20FOR%20THE%20YEAR%20ENDED%2031%20DECEMBER%202020).
The pipeline also attempts the Documents API DOCX endpoint and uses the PDFs
consistently for table extraction.

## Run it

From the repository root:

```bash
uv sync
uv run python python/14-extract_trust_fund_schedules.py
```

To rerun against already retrieved source files without network access:

```bash
uv run python python/14-extract_trust_fund_schedules.py --no-download
```

Build the entity crosswalk after Stage 2 exists:

```bash
uv run python python/15-build_trust_fund_entity_crosswalk.py
```

Export the compact entity and contributor datasets, then refresh the frontend
year manifest:

```bash
uv run python python/16-export_trust_fund_json.py
uv run python python/99-generate_manifest.py
```

Use `--years 2023 2024` for a subset. The default output directory is
`data/trust-fund-schedules/`. Source PDFs, the manifest, canonical extraction
tables, crosswalk CSVs and quality reports are versioned. Duplicate exports
remain gitignored; see that directory's README for the retention policy.

## Outputs and grain

- `source-manifest.json`: one row per annual source, including source catalogue,
  optional Digital Library record ID, symbol, source URLs, local path, byte
  size, and SHA-256.
- `stage1/tables.jsonl` and `stage1/tables/*.csv`: literal physical table cells.
  Each table records its page, schedule number, canonical fund identity, column
  bands, and source row coordinates.
- `stage2/funds.csv`: one row per three-character trust-fund code.
- `stage2/fund-years.csv`: one row per calendar year and trust-fund code.
- `stage2/schedule-groups.csv`: all table-of-contents headings in each annual
  PDF, including their schedule prefixes, original extracted text and physical
  PDF pages. Fund-years retain their selected-year group code, name and heading
  page. The MPTF heading applies to the separately extracted Schedule 8.1 matrix.
- `stage1/mptf-tables.json`: literal Schedule 8.1 matrix columns and cells,
  including current and comparative periods and physical PDF pages.
- `stage2/mptf-statement-facts.csv` and `mptf-source-controls.csv`: named MPTF
  accounts and printed controls, kept separate from three-character coded funds.
- `mptf-quality-profile.json`: current expense reconciliation and retained source
  blanks and comparative discrepancies.
- `crosswalk/mptf-entity-crosswalk.json`: reviewed ARWO note matches and source
  CSV rows for organizational attribution; ARWO amounts are not copied.
- `stage2/fund-descriptions.csv`: annual annex descriptions, matched by the
  source year's base schedule number to its fund code, with physical PDF pages.
  This metadata file is refreshed by the frontend export step (`16-`).
- `stage2/statement-facts.csv`: long-form statement facts by fund, period,
  statement, section, and line item.
- `stage2/counterparty-flows.csv`: contributor, receivable, transfer, adjustment,
  and printed-total rows. `is_total` must be excluded when aggregating named
  counterparties.
- `stage2/trust-fund-schedules.json`: the same logical model nested by fund and
  annual period.
- `quality-profile.json`: validation gates, source exceptions, warnings, and
  per-year extraction counts.
- `crosswalk/trust-fund-entity-crosswalk.csv` and `.json`: one row per fund
  code, with audited entity, historical priority/section evidence, match method,
  confidence, and optional PPB entity ID.
- `crosswalk/unresolved-review.csv`: funds displayed under Unmapped Trust Funds pending verified entity assignment.
- `crosswalk/quality-profile.json`: mapping cardinality, value-weighted coverage,
  unresolved cases, section changes, and known limitations.
- `public/data/budget-trust-funds-{year}.json`: current-period trust-fund expenses for every source fund, grouped by entity or Unmapped Trust Funds, with individual funds as children.
- `public/data/trust-fund-contributors-{year}.json`: signed contributor rows
  and Schedule 8.1 voluntary contribution amounts, with recipient funds and
  mapped entities, adjustments, and per-fund named-row reconciliation.

All monetary values are integer United States dollars. A printed dash is stored
as zero with a separate `*_reported_as_dash` flag. Negative parenthesized values
remain negative. Source page, table, row, and reported text are retained for
audit and manual comparison.

### Fund descriptions and sidebar names

The frontend export reads each annual PDF's annex describing the authority,
goals and objectives of the funds. It joins exact schedule numbers to that
year's fund-code registry; missing or duplicate descriptions fail the export.
Descriptions are not borrowed from another year. Schedule 8.1 uses named fund
columns rather than three-character fund codes. Its accounts receive stable
portal identities without invented source codes. Their annual annex description
is shared portfolio scope, explicitly labelled as such in the sidebar.

Extraction removes the paragraph number, page footers and line wrapping while
retaining the source wording. Fund nodes export `description` and
`descriptionBlocks` and `descriptionSources`, including every physical PDF page containing the text.
Consecutive lettered items at the start of source lines are displayed as lists,
with wrapped lines joined within each item. Inline references such as “(a) … and
(b) …” remain prose. The exporter matches reviewed citation excerpts from
`data/trust-fund-schedules/description-citations.csv` by fund code and saves
link offsets and UN document URLs with each paragraph or list item. To add a
citation, record the annex wording and the verified document URL in that table,
then rerun the frontend export. The sidebar renders the stored links within
the source wording.
These citations remain separate from the financial statement evidence and are
shown in the sidebar's existing Source references section. The sidebar displays
the full fund name as its title and its code as the subtitle. Each year shows
the fund name printed in that year's schedule; damaged-font runs in extracted
titles are decoded (`printed_fund_title`). Search finds a fund by its latest
name and by its earlier printed names.

## Validation policy

Stage 2 is written only if all blocking gates pass:

1. each base schedule resolves to one canonical fund identity;
2. each fund-year has exactly one financial-position and one
   financial-performance table;
3. normalized statement keys are unique and the position/performance equations
   reconcile;
4. each counterparty row reconciles its components to its printed total, subject
   only to explicit source-layout exceptions;
5. each financial-performance voluntary-contribution amount reconciles to a
   printed contribution-schedule total.

`--allow-validation-failures` is available only for parser diagnosis. It writes
stage 2 but still exits non-zero. Normal downstream runs should never use it.

The current full-corpus run finds 159 fund codes, 1,265 fund-years, and 5,245
literal tables across the nine retained annual schedules (2017–2025); see
`data/trust-fund-schedules/quality-profile.json` for the counts of the latest run. The exact-title Digital Library search does not
return the 2020 schedule, but the official Documents System serves its PDF. The
pipeline records 2020 as a Documents-only source rather than synthesizing it or
pretending it has a Digital Library record ID.

The Documents endpoint is sensitive to URL construction: the slash in the
`DMSPC/OPPFB` pseudo-symbol must remain unescaped. With that corrected, DOCX is
available for the 2017 source but not the other seven; the manifest preserves
every attempted URL and response. PDF remains the extraction format so that all
years use one consistent parser and validation path.

The quality report preserves one known source inconsistency: in fund `PDF`'s
2022 financial position, printed total assets less printed total liabilities is
$124,041,540, while printed total net assets is $124,131,540. The $90,000 source
difference is not silently corrected.

## Entity crosswalk policy and limitations

The old Secretariat expense extract stores the trust-fund label in `NOTE` and
assigns each observed label to one `ENTITY` and one `PRIORITY_AREA`. The
crosswalk accepts presentation-only normalized name matches and the reviewed
aliases in `data/trust-fund-entity-crosswalk-review.csv`; it never auto-accepts
a fuzzy match. Its expected grain is exactly one row per schedule fund code.

The mapping is one-way, not one-to-one: a mapped fund has one audited entity in
the 2019–2023 extract, while an entity commonly has many funds. Section is not
used as the entity key because three historical fund labels move between
sections over those five years. All observed parts and sections remain in the
output as audit evidence.

The old site's procedure for assigning fund names to entities was not
published, so this is a reproducible reconstruction of observed assignments,
not an official UN crosswalk. Four fund codes (DVA, EER, GNA and MWF) remain unresolved rather than assigned from institutional guesswork; MWF (Memorial Wall for Fallen UN Peacekeepers, 2024 and 2025) is shown under Unmapped Trust Funds because no schedule names its administering department. Five funds without an old-extract row are mapped from the entity that their schedule title or annex names, as recorded in the reviewed CSV (ANC, MPS, SWE, TSO and YEA). The reviewed CSV records candidates and
reasons for manual verification. One accepted mapping, the CERF loan component
(`CLR`) to OCHA, is medium confidence because the old extract includes CERF but
does not itemize the dormant loan component separately; it is marked
`relation_type=inferred` rather than `name_match`.

Annual expense patterns are retained as an independent diagnostic, not as a
join rule. The old extract does not exactly reproduce every schedule expense:
it contains rounding and larger legacy adjustments. This prevents a false
claim that the reconstructed name bridge is also an accounting reconciliation.

PPB entity IDs are attached when the audited entity has a stable match in the
local PPB entity dimension. Missing PPB IDs are expected for missions, envoys,
pooled funds, residual mechanisms, and other entities outside the PPB
dimension; this does not invalidate their audited-entity mapping.

Finally, the relationship is organizational attribution only. It does not show
that a donor financed a particular entity expense or subprogramme in the same
year. Schedule amounts are gross fund accounts with transfers and must not be
added to PPB extrabudgetary expenditure or consolidated Secretariat totals.

## Frontend metric and contributor limitations

The entity view uses current-period `Total expenses` for **every fund in the
source schedule**, including funds with no approved crosswalk or no crosswalk
row at all. Missing mappings use the stable pseudo-entity
`trust-fund-entity:UNMAPPED`, labelled **Unmapped Trust Funds**. This is not a UN
entity. Signed and zero expenses remain in the data. The List view includes
funds with zero or negative expenditure.
Totals include all signed source amounts. Positive tile totals can therefore
differ from the signed schedule total. RB and OA are unavailable for this source.

The expenditure page defaults to **By group**, using each fund's selected-year
table-of-contents heading and stable colours keyed by schedule prefix. Search
matches group names and includes signed amounts in the total. The balanced
treemap packs small categories into a shared bottom block.
**By entity** uses the existing organizational crosswalk. Funds keep the same sidebar
identities, descriptions, amounts and source references under both lenses.
Groups are independent of PPB parts and entity ownership: entities can span
headings, and a fund can change headings across years (SIM moves from group 4
to group 2 in 2020). Unmapped entities retain their reported schedule group.
Schedule 8.1 supplies the eighth group, including all named UN-controlled MPTF
accounts printed in that year's matrix. This does not represent the entire UNDP
MPTF portfolio.

The matrix extractor reads each statement's headers independently, including
rotated pages and changed comparative column orders. Across 2017–2025 it exports
44 current-year account records. Current expense columns reconcile exactly to
each printed total. The 2025 signed total is $152,450,936 across six accounts.
Negative adjustments remain in the total and are visible in List.
An absent annual column does not create a zero observation. Printed
blanks remain unknown, including Peacebuilding's 2019 other-liabilities cell;
the 2023 publication's 2022 comparative revenue discrepancies are retained in
the quality profile.

ARWO supplies attribution evidence only. Its separately reported Peacebuilding,
Haiti and COVID-19 groupings are labelled fund accounts rather than departments.
Expenses and available balance categories come directly from Schedule 8.1.
Where only some funds of a group print a balance category, the sidebar shows
the sum of those funds as a partial sum ("N of M funds"), never as the group
total. Matrix expenses
include grants and transfers and are not an elimination-adjusted addition to
Secretariat or system totals. These accounts already appear in the ARWO-based
Overview; this export changes only the Trust Funds view. Differences between
Schedule 8.1, consolidated notes and ARWO are not overwritten.

Schedule 8.1 reports voluntary contributions by recipient account. The
Contributors tab shows the printed amounts under **Contributors unspecified**,
with fund-level destinations and source citations. This aggregate remains
separate from rows that identify the UNDP MPTF Office as the counterparty.
The export uses each publication's current-period columns, retains negative
adjustments and printed zeros, and leaves blank cells unreported. The MPTF total
is included in the exported statement and contributor totals and is identified
by `mptf_voluntary_contributions_usd`. Named-row reconciliation continues to
cover the individually coded funds.

The MPTF Office publishes donor-level deposits. In 2024, Peacebuilding Fund
deposits were $125.606 million, compared with $104.864 million in voluntary
contributions recognized under Schedule 8.1. The audited accounts recognize
binding agreements, including future instalments, and the consolidated fund
totals already include controlled MPTF amounts. Deposits can be presented as
a separate measure with their own source. Assigning them to the schedule's
recognized contributions would require a reconciliation by fund and year.
[MPTF Office 2024 financial report](https://mptf.undp.org/sites/default/files/documents/2025-05/pbf_2024_annual_financial_report.pdf)
and [2024 Volume I, note 27](https://digitallibrary.un.org/record/4090309/files/A_80_5_%28Vol._I%29-EN.pdf#page=280).

The 2025 individual schedule prints $147,355,357 in voluntary contributions
to controlled MPTFs. Its Peacebuilding Fund footnote identifies $6 million
from the Peacebuilding Account (64PBA). The chart shows that amount under
Internal transfers and $141,355,357 under Contributors unspecified. The two
categories sum to the printed schedule total. The second amount rounds to
the $141.4 million reported in the consolidated accounts. The matrix's
separate Other transfers and allocations line is retained in the statement
extract. The MPTF series uses the voluntary contributions line across years.
[2025 Schedule 8.1](https://digitallibrary.un.org/record/4125943/files/%28DMSPC_OPPFB%29_FINANCIAL_STATEMENTS_FOR_THE_YEAR_ENDED_31_DECEMBER_2025-EN.pdf#page=436)
and [2025 Volume I, note 27](https://documents.un.org/doc/undoc/gen/n26/142/06/pdf/n2614206.pdf#page=260).

The resident coordinator fund prints the coordination levy as a separate
column. The extractor retains $41,952,974 in 2024 and $41,985,269 in 2025
as components of the respective voluntary contribution totals.
[2024 Schedule 6.22.1](https://digitallibrary.un.org/record/4087012/files/%28DMSPC_OPPFB%29_FINANCIAL_STATEMENTS_FOR_THE_YEAR_ENDED_31_DECEMBER_2024-EN.pdf#page=405)
and [2025 Schedule 6.22.1](https://digitallibrary.un.org/record/4125943/files/%28DMSPC_OPPFB%29_FINANCIAL_STATEMENTS_FOR_THE_YEAR_ENDED_31_DECEMBER_2025-EN.pdf#page=410).

Both extraction (`14-`) and export (`16-`) refresh the heading metadata directly
from each year's PDF. Heading recognition follows physical line order and the
next schedule number; missing or duplicate groups fail instead of borrowing a
heading from another year. Narrow reviewed repairs cover underline artifacts
and the damaged font on the 2024 contents page. Fund source references include
the selected-year heading's physical PDF page.

The contributor view includes three disjoint flow categories:

- Recognized voluntary contributions, selected before the statement-matching
  printed voluntary total.
- Inter-agency contributions and transfers, including UNDP MPTF.
- Internal transfers between accounts.

The contributor treemap groups voluntary contributions as Government, Others,
or Category not reported when the source names the contributor without a
category. Contributors unspecified is reserved for Schedule 8.1 amounts without
contributor identities. It also displays
Inter-organizational arrangements and Internal transfers. Classification follows
each source row, so one contributor can appear in multiple groups. Tiles and
their source links follow the selected category, while the sidebar shows the
contributor across categories.

Recognized category headings are retained on tall PDF pages and continuation
pages. In the 2025 LLB contribution table, the missing opening Government
heading is reconstructed only for the reviewed 16-row block closed by its
printed $31,075,564 Total Government. Exact table identity, row boundaries,
subtotal and signed row sum must match; changed evidence fails extraction.
Source-reference labels disclose this subtotal basis. No categories are inferred
from contributor names. OUN's two negative 2025 rows have no reported category
and remain Category not reported. Negative-only categories keep their controls
and signed totals without receiving artificial treemap area.

All use signed printed amounts, net of the row's refunds and adjustments.
Receivable balances, printed subtotals and grand totals are excluded from named
contributors. Present-value and voluntary-schedule internal adjustments remain
separate. Continuation-page rows parsed under a voluntary-table layout **after**
its statement-matching total are classified as transfers, retaining their
original physical PDF page and coordinates. Each fund reconciles separately
against voluntary contributions and other transfers and allocations in its
financial-performance statement. Extraction residuals remain explicit and are
never assigned to a contributor. The displayed completeness is recalculated for
this expanded scope; it is not a claim of perfect extraction.

MPTF counterparty spelling variants normalize to **UNDP Multi-Partner Trust Fund
Office**. No upstream pooled-fund identity is inferred from that administrative
agent name. Each contributor and destination retains a flow-type breakdown and
page-specific evidence. These are **gross fund-account flows**, not cash receipts
or new external funding: internal transfers can count previously contributed
money again. Do not add them to original government contributions or consolidated
Secretariat revenue. Investment/other revenue is not attributed to invented
contributors.

### Latest ARWO mapping evidence

The crosswalk builder optionally reads `data/internal/ARWO_2019-2025.xlsx`, sheet
`Data_Raw_19-25` (also presented in its `TF-Entity` pivot). It fills only unresolved
mappings with exact normalized fund names and a unique entity and priority area;
existing mappings are preserved. The output records the file name, sheet and
SHA-256. Without that file, unresolved funds still appear under the fallback
pseudo-entity. A command-line option of the crosswalk builder selects the input file explicitly (see its `--help`).

The reviewed CSV maps ANC to UNAMA and SWE to the JIU from their schedule
titles, YEA (Yemen Special Envoy) to the Office of the Special Envoy for Yemen
from its title. These are the same entities as in the overview. MWF (Memorial
Wall for Fallen UN Peacekeepers) stays unresolved: its annual-report rows are DPO
in the overview, but no schedule names its administering department. A reviewed
`unresolved` decision outranks the annual-report name match, so the fund is shown
under Unmapped Trust Funds in 2024 and 2025 on the Trust Funds page; the Secretariat
overview keeps its annual-report entity. DVA, EER and GNA have no exact-name match
and remain unresolved; none of them occurs in the 2024 or 2025 schedule. All 145
source accounts are included in the 2024 export.

Organizational attribution is not proof that a contributor funded a specific
entity expense or activity. This source still covers the **Schedule of Individual
Trust Funds**, not every trust fund elsewhere in the UN system or MPTF portfolio.

For the separate UNEP, UNODC, UN-Habitat and ITC accounts, see
[Secretariat membership and separately reported extrabudgetary funds](../research/data-sources-overview/secretariat-separate-xb-funds.md).
That investigation identifies additional fund and segment sources and the
accounting boundaries needed before expanding coverage.

The [four-entity integration plan](../plans/trust-fund-source-integration-plan.md)
documents the source-aware schema, contributor coverage, adapters, validation
gates and remaining retrieval needs. The expenditure export now adds a separately
labelled group while retaining the original schedule amounts and identifiers.

The broad XB extraction is now runnable with
`uv run python python/22-extract_secretariat_xb.py`. Its
[source-attributed tables and quality profile](../../data/trust-fund-source-candidates/README.md)
retain the four entities' available XB detail without deciding the legal
trust-fund boundary. Run `uv run python python/16-export_trust_fund_json.py`
after extraction to rebuild the website JSON. The separate reports use entity
totals as entity areas, with gross UNEP fund-group and Habitat segment shares
subdividing those areas. Their sidebars retain account detail and reconciliations.
The combined expenditure headline is explicitly unconsolidated. Years without
directly extracted report figures remain unavailable; ARWO does not supply
fallback amounts. Contributor sources use separate selectable views because
their measures differ.

## Suggested manual checks

- DDN, 2023: total expenses should be **$1,482,068,475**; the contribution
  schedule spans PDF pages 308–309 and totals **$1,643,872,511**.
- CER, 2023: the final contribution total is printed without a `Total` label;
  it should be retained as **$251,048,887** with source coordinates.
- QGA, 2017–2019: verify the older horizontal statement layout, especially
  leading digit groups and the split between current and prior periods.
- CAF/AHA/CCR continuation pages: verify they remain attached to those funds and
  do not create the false codes EOH/TUM/WHP.
- HCB, 2020: its unnumbered contribution page should remain attached to HCB and
  total **$402,562**.
- CLO/JTA/HBP, 2020: verify the split contribution labels and the HBP transfer
  row with **$214,000**, **($25,867)**, and **$188,133**.
- Review every entry in `known_source_exceptions`, `flow_arithmetic_exceptions`,
  and `warnings` before approving a new source vintage.

Run the focused parser tests with:

```bash
uv run python -m unittest discover -s python/tests
```

## Frontend page citations

The frontend exports retain `supportingSources` for fund expense leaves and contributor
fund destinations. Each reference uses the source manifest's PDF URL and the
one-based **physical PDF page** from Stage 2, with the fund, schedule, reported
row, and selected column. These pages are not printed page labels. Entity totals
gather all of their funds' references at display time; contributor totals gather references
from their destinations. The sidebar source sections expose these links without
adding source markers to chart amounts. Source amounts remain unchanged; the expanded contributor selection is described above. Generic document references remain as a fallback for older
exports without page provenance.

## Expenditure and source scope

The [audited Schedules of Individual Trust Funds](<https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds>) accompany the UN’s Volume I accounts and report finances for individual funds. We extract reported expenses and group funds by the responsible entity. Funds without an identified entity appear under Unmapped Trust Funds.

This includes the UN-controlled funds administered by UNDP’s Multi-Partner Trust Fund Office and reported in Schedule 8.1. We retain the selected year’s printed total expenses and fund names, including negative corrections. These accounts form the MPTF group; the entity view uses the ARWO fund assignments, with fund-account groupings identified separately from departments. These amounts already appear in the ARWO-based Overview and must not be added to it again.

Schedule 8.1 expenses can differ from the consolidated financial-statement notes and from ARWO amounts in earlier years. We preserve the schedule’s figures. The Contributors tab includes its voluntary contribution totals under Contributors unspecified.

Totals retain negative amounts. The List view includes funds with zero or negative expenditure. Fund-level accounts can include transfers between funds and overlap with other Secretariat views.

The Technology Bank trust fund’s 2024 current-asset lines sum to $5,297,950 against a printed subtotal of $5,301,546, a difference of $3,596. The UN Peace and Development Trust Fund’s 2022 assets less liabilities are $90,000 below its printed net assets. The financial position figures retain the statement totals in both cases.

The Secretariat also manages trust funds for UNEP, UNODC, UN-Habitat and ITC. Their finances are reported separately and are not in the Schedules of Individual Trust Funds. Without the `additionalTrustFunds` flag (`public` and `preview` profiles), the view excludes them in every year, and the public FAQ `unep-habitat-unodc-itc` does not say that the Extrabudgetary page shows them. With the flag (`full` profile), the view adds them as the separately labelled group Separately reported entities, for the years with extracted reports (2023 and 2024, and 2025 for UNEP, UNODC and UN-Habitat; ITC’s 2025 financial report does not give its gross extrabudgetary expenditure); other years have only the schedules.

Separately reported entities covers UNEP, UNODC, UN-Habitat and ITC. Entity totals use reported expenditure excluding regular-budget expenses where available; ITC uses gross extrabudgetary programme delivery. Detail uses the source’s fund, account or programme segments. Gross detail can differ from the entity total after eliminations; both are identified in the sidebar.

These sources have different accounting boundaries and unreconciled transfers between them. Their sum is reported expenditure across the selected sources. Each figure links to its report; missing years remain unavailable.

## Reported contributions and transfers

We extract contribution and transfer rows from the [audited Schedules of Individual Trust Funds](<https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds>), retaining refunds and adjustments. These are accounting flows, including inter-agency and internal transfers, so the same funding can appear more than once. Receivable balances are kept separate.

Schedule 8.1 reports voluntary contributions to UN-controlled MPTF accounts by recipient fund. They appear under Contributors unspecified because the schedule gives no contributor breakdown. We retain signed amounts and leave blank cells unreported. Transfers elsewhere in the schedules that identify the UNDP MPTF Office keep that source attribution.

Each contributor is linked to the funds listed in the schedules. We group those funds by the Secretariat entity responsible for them, using the same assignments as in the expenditure view.

In 2020, the ECA miscellaneous technical cooperation funds (HDM) transfer schedule totals $1,852,540. Deducting its separately printed $3,331 present-value adjustment gives the $1,849,209 reported in statement revenue. Both totals round to the same displayed amount. [2020 transfer schedule, PDF page 227](<https://documents.un.org/api/symbol/access?s=%28DMSPC%2FOPPFB%29%20FINANCIAL%20STATEMENTS%20FOR%20THE%20YEAR%20ENDED%2031%20DECEMBER%202020&l=en&t=pdf#page=227>)

Separate entity views keep each source’s own measure: UN-Habitat interim contributions and transfers, ITC extrabudgetary funding received, and UNODC indicative pledges. Source periods and coverage are shown with the data. UNEP contributor documents are available as references.

UN-Habitat’s 2023 Latin America and Caribbean technical cooperation donor rows sum to $6,822,700. The region’s reported total is $6,890,800. The $68,100 difference remains unallocated to donors.

UNODC’s March 2025 snapshot of 2023 pledges totals $453,853,084.35. The November 2025 report gives $453,869,467 for 2023, an increase of $16,382.65. Both totals round to the same displayed amount. The contributor detail uses the March snapshot. The later report provides the aggregate comparison.
