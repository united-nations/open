# OCHA Pooled Funds Data Hub

For the source inventory, refresh command and validation controls, see the [pipeline guide](../../data/ocha/README.md).

The [OCHA Pooled Funds Data Hub](<https://pfdata.unocha.org/>) supplies official downloads for the Central Emergency Response Fund (CERF) and country-based and regional pooled funds (CBPFs): contributions, sector allocations and project details. Two further downloads with the Data Hub’s own contribution and allocation totals are used as checks. These include allocations to UN agencies, international and national NGOs, and other partners.

Coverage is 2019–2025, the closed years for which both portfolios are checked against the Data Hub’s financial totals. Current and future years are excluded. Earlier years are not offered in this combined view. Amounts are nominal US dollars. Paid contributions and outstanding pledges use the source fiscal year; allocations use the source allocation year. Allocations are not expenditure or proof of cash transfer. Contributions and allocations in a year need not match.

Sector allocation amounts determine all allocation totals, including recipient and project breakdowns. Project descriptions and recipient identities enrich these amounts; missing details remain visible as unspecified. Separately reported project budgets can differ from sector allocations and do not replace them. The Data Hub’s contribution charts truncate amounts to whole dollars; the contribution downloads retain cents. Signed adjustments, including negative pledges, are preserved.

CERF is one global fund: country names in its allocation data are destinations, not separate funds. Regional contribution envelopes remain separate from their country allocation envelopes; their contributions are not apportioned to countries. Explicit equivalents reconcile fund labels across OCHA downloads, while older country funds remain separate from newer regional envelopes. Missing fund-year measures remain unavailable.

Contributor and organization links use established portal identities with matching CEB coverage in the same year. Source contributor and recipient categories are retained; NGO and generic recipient buckets are not recast as UN organizations. Contributions do not establish donor-to-project funding flows.

Several humanitarian funds also appear in the Multi-Partner Trust Fund Office portfolio. OCHA allocations, MPTF Office deposits and transfers, and CEB recognized revenue describe different stages of potentially overlapping financing. These totals must not be added together or added to Secretariat figures. No trust-fund account reconciliation is applied.

[Explore OCHA humanitarian funds](<https://open.un.org/system/pooled-funds/>) or use the Data Hub’s CSV downloads for the original observations. Source URLs, retrieval dates, hashes and annual financial checks are retained with each import.
