# UNINFO processing

UNINFO Cooperation Framework resources remain separate from CEB and Secretariat
finances. `python/08-fetch_uninfo.py` queries the live UNINFO API for the 2024
finance year; the retrieval date is kept in `data/uninfo/raw/provenance.json`,
in every export (`retrievedAt`) and in the UNINFO source credit. The current data
was retrieved on 16 December 2026.

The workspace filter of the API (`workspaceIds=<id>&financeYears=2024`) gives no
answer or a fragment for some workspaces with 2024 data, for example Ethiopia and
Sudan. The fetch therefore uses these queries:

- **Controls:** `grouping=workspace&financeYears=2024`, without a filter. One row
  per workspace; the rows sum to the global SDG answer.
- **Workspace detail:** SDG groups, projects and results framework with
  `planIds=<plans of the workspace>&financeYears=2024`. The plans come from
  `grouping=plan&financeYears=2024`.

The fetch stops when a workspace answer is empty, when its SDG groups do not sum
to its control, or when the controls do not sum to the global SDG answer. The
export also requires every framework level and the project rows of a workspace
to sum to its control.

All 118 workspaces with 2024 data are exported, for 154 countries and
territories. A country listed by more than one workspace with 2024 data is
assigned to the workspace for that country alone (Seychelles). Countries in a
shared workspace (the Pacific, the Caribbean, and Malaysia with Brunei
Darussalam and Singapore) carry the workspace totals, labelled as shared; these
are not allocations to each country. Djibouti, Jordan, Kuwait, Myanmar,
Nicaragua, the Syrian Arab Republic, the United Arab Emirates and the Democratic
People's Republic of Korea have a UNINFO workspace but no row in the 2024
controls (checked 16 December 2026), so they are not in the 2024 view. Their
country panels say that UNINFO has no 2024 data for them, as for every country
without a 2024 row.

## SDG groups and overall resources

Country **Overall** resources sum every reported group in that country's SDG
response, including the group whose source SDG ID is null. That group is exported
as `unclassified` and displayed as **Not classified by SDG**. It is a reported
classification gap, not a calculated balance or an allocation to any numbered
goal. An absent group remains absent; an explicitly reported zero group remains
present. Signed observations are retained.

The global SDG export preserves the global source response independently,
including its own null-ID group where reported. It does not calculate a global
amount from country sums. Country comparisons include only verified 2024
country observations and exclude shared-workspace totals, so they need not sum
to global observations.

## Results framework identity

Strategic priorities, outcomes, and outputs use the API's stable source IDs.
Display codes can repeat under different parents and never establish duplicate
identity. The API can give one source ID in several dated versions. The data
decides how they combine: each level must sum to the workspace control. When all
versions together give the control, each version holds a share and the shares
are added (Mali: two versions of each strategic priority and outcome, four of
each output). When one version per ID gives the control, the versions repeat the
amount and count once. Any other result fails export for review. The metadata of
the version with the latest end date is retained; conflicting codes or parent
relationships fail export. Project rows combine in the same way, one row per
organization and sub-output.
Every retained outcome and output must link to its reported parent at the
preceding level; orphaned IDs fail export rather than silently disappearing.
Parent and child financial amounts describe overlapping hierarchy levels and
must not be summed together.

Regression checks in `python/tests/test_uninfo_integrity.py` compare every
exported framework identity and parent with the retained raw snapshot, and check
country and global SDG amounts independently against their own source responses.

## Country and goal breakdowns

Country and goal sidebars use [UNINFO](<https://uninfo.org/>) data on resources required, available and spent for UN Cooperation Framework activities in programme countries. We group reported figures by country, organization and goal. Shared workspace totals are labelled; country-by-goal breakdowns use records with a verified country and annual reporting period.
