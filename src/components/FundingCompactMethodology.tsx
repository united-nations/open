import Link from "next/link";
import { FUNDING_COMPACT_SOURCES } from "@/lib/fundingCompact";

export function FundingCompactMethodology() {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-gray-600">
      <p>
        The{" "}
        <a className="underline" href={FUNDING_COMPACT_SOURCES.compact}>
          May 2024 Funding Compact
        </a>{" "}
        renews the 2019 agreement on better funding and stronger results.
        Commitments are voluntary and shared by Member States and UNSDG
        entities. Financial targets generally use 2027 data; organizational
        monitoring ends in 2028, with final publication in Q2 2029.
      </p>
      <p>
        The page separates calculations from original financial records and
        published Compact benchmarks. The{" "}
        <a className="underline" href={FUNDING_COMPACT_SOURCES.framework2026}>
          26 May 2026 framework
        </a>{" "}
        supplies the current official baselines, observations and targets; its{" "}
        <a className="underline" href={FUNDING_COMPACT_SOURCES.framework2025}>
          2025 edition
        </a>{" "}
        supplies earlier observations. A newer observation supersedes an older
        one for the same year. Survey indicators, qualitative milestones and
        unavailable observations are retained. Unknown values and undated
        baselines are not converted to zeros or assigned invented years.
      </p>
      <p>
        Seven CEB source comparisons are independently calculated from the
        retained original CSVs. Member State measures use explicit
        government-source records matched to the 193-member roster, with shared
        name aliases. Core means voluntary core including untied in-kind
        contributions; assessed revenue is excluded. Counts use positive
        voluntary totals for the 30% threshold and strictly more than $10
        million for the volume threshold. Growth uses total CEB core revenue
        less the ten largest Member State core contributions, with 2022 as the
        comparator and an annual ranking of the top ten.
      </p>
      <p>
        These CEB series cover all UN functions. They are not exact
        development-only Compact scores: public revenue CSVs lack the
        development/humanitarian function breakdown used by DESA. The
        recipient-side R03A pooled financing code also differs from donors’
        deposits into development pooled funds. The non-government comparison
        uses explicit contributor categories, excludes unknown contributor C09,
        and does not reclassify non-member governments. No expenditure shares
        are used to allocate revenues and no source discrepancy is forced to
        match a published score. Exact Compact values remain reported-only
        pending a compatible source breakdown.
      </p>
      <p>
        The Joint SDG Fund (IPS00) and Peacebuilding Fund (PB000) series sum
        original Multi-Partner Trust Fund Office Gateway deposit records and
        validate them against independent source fund controls.
        Source-classified feeder-fund deposits are excluded, while refunds
        remain separate. Each year retains its own retrieval date. Cash receipt
        dates can differ from pledge and contribution recognition dates. The
        Gateway does not separately identify the assessed component of
        Peacebuilding Fund deposits, so its series is not a voluntary-only
        reconstruction. From 2025 the framework’s $500 million Peacebuilding
        Fund target includes $50 million in assessed contributions.
      </p>
      <p>
        All calculations preserve signed amounts and propagate source blanks to
        unavailable annual values. Missing years are gaps. CEB system-wide
        coverage and donor detail change over time, including ITC’s missing 2025
        report. Source charts mark the 2019 launch, 2024 renewal and individual
        target dates; target amounts are shown only on reported-framework charts
        because the source comparisons have different bases. Financial amounts
        are nominal US dollars and are not added across datasets.
      </p>
      <p>
        Open an indicator on the{" "}
        <Link className="underline" href="/system/funding-compact">
          Funding Compact page
        </Link>{" "}
        for its formula, annual values, scope and source links. The JSON
        download includes calculated components and input-file hashes. Official
        source values remain authoritative.
      </p>
    </div>
  );
}
