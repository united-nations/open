# OCHA humanitarian pooled funds

Official public downloads from the [OCHA Pooled Funds Data Hub](https://pfdata.unocha.org/).
No OneGMS, CERF or FTS API is needed to refresh this feature. The three main download
URLs are exposed by the Hub's [CSV button code](https://pfdata.unocha.org/assets/js/buttons.js).
Two additional public CSVs used by the Hub provide independent financial controls.
All source URLs, retrieval times and SHA-256 hashes are in `source-manifest.json`.
Original CSVs are retained under `raw/` for offline replay; browser exports are derived.

## Refresh

```
uv run python python/33-export_ocha.py --fetch
uv run python python/99-generate_manifest.py
```

Without `--fetch`, replay retained CSVs and verify their hashes. The full retained
history is regenerated together; there is no partial-year snapshot replacement.
All financial checks run before a refresh replaces evidence or public exports.
An import that does not reconcile fails, rather than silently dropping a year.

## Financial scope

- Initial coverage: **2019–2025**, common closed-year coverage for both CERF and
  CBPF in the independently published Data Hub allocation controls. This does not
  assert that earlier official allocations are incomplete. Open/future years are
  excluded. Future closed years must pass the same controls before being exposed.
- `sector-allocations.csv`: authoritative allocation amounts (`ClusterBudget`), by
  allocation year. All rows are retained, including identical-looking rows: summing
  them reconciles to the Hub; deduplicating them would incorrectly reduce totals.
- `project-details.csv`: descriptions and recipient identities, joined by fund
  type, allocation year and project code. Its `Budget` is retained as
  `reportedProjectBudget`, but never replaces authoritative sector amounts. CERF
  2022, for example, has different sums in the project and sector publications.
- `contributions.csv`: `PaidAmt` and `PledgeAmt`, by fiscal year, kept separate.
  Outstanding pledges are not expenditure or cash receipts. Negative source
  adjustments remain signed. Local-currency columns are not added to USD amounts.
- `allocation-controls.csv`: allocation sums must match per year and fund type
  within one cent (the controls contain floating-point serialization noise).
- `contribution-controls.csv`: includes closed funds. The Hub truncates each
  aggregate contribution row to whole dollars. Preserve the main CSV's cents;
  require differences to remain within $1 per control row. `validation.json`
  records the original sums, differences implicit in them, and row bounds for
  paid contributions and pledges separately, by year and portfolio.

CERF is one global fund; its allocation `PooledFundName` is the destination country.
For CBPFs, source fund/envelope names are retained. The explicit `FUND_NAMES`
equivalents in the exporter handle observed names across the downloads; there is
no fuzzy name matching. Old country funds and regional envelopes stay separate.
Regional contribution envelopes are not allocated to their country envelopes.
An allocation-only or contribution-only fund-year keeps the absent measure null.

Pakistan's 2025 allocation publication still labels $1,632,784.64 as `Pakistan`,
while its contribution publication labels $1,172,353.74 as `Pakistan (AP-RHPF)`.
The Hub's allocation control also uses its older Pakistan reporting identity.
These labels do not establish distinct accounts or continuity of the historical
fund. Keep the source series separate and disclose the ambiguity in the affected
2025 sidebars and selected-fund trends. The [UN's September 2025 briefing](https://www.un.org/sg/en/content/highlight/2025-09-04.html)
describes Pakistan assistance from the regional fund, but does not supply a
project-level crosswalk between these downloaded financial records.

Contributor/recipient links use canonical portal mappings and same-year CEB
coverage. Source category labels are never inferred from names. Generic recipients
and NGOs stay distinct from named UN organizations. No pooled donor contributions
are attributed to downstream recipients, projects or countries.

The contributor **European Commission** links to the CEB contributor
**European Union** (CEB category "EU and European Commission"). For some CBPF
grants (Syria Cross-border, Sudan and Myanmar; USD 4–76 million a year in
2019–2025) the project details give only the organization type as the name
("UN Agency", "International NGO", "National NGO") and a blank agency short
name. The Data Hub does not give the reason. These grants are not assigned to
any organization: the fund panel marks them "name not given in the source", and
the OCHA part of an organization panel gives that year's total to unnamed UN
agencies.

## Overlap and presentation

Allocations are neither expenditure nor cash transfers. Contributions and
allocations have different year definitions and need not match. OCHA overlaps
with the MPTF Office portfolio and with CEB recipient revenue. Never add these
datasets together or join them to Secretariat trust-fund accounts.

The OCHA subtab and contributor/organization sections inherit `pooledFunds`:
enabled in `preview` and `full`, disabled in `public`. CEB thematic-fund data and
FTS are outside this implementation.
