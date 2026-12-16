"use client";

import Link from "next/link";
import {
  OchaFundsProfileSection,
  ochaFundRows,
} from "@/components/OchaFundsProfileSection";
import { unnamedUnAgencyGrants } from "@/lib/ochaFunds";
import {
  FinancialPanelHeading,
  FinancialPanelTotalRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import { usePooledFunds, usePooledFundYear } from "@/hooks/usePooledFunds";
import { useOchaFundYear, useOchaFunds } from "@/hooks/useOchaFunds";
import {
  PooledFundsRankedRows,
  groupPooledRows,
  type PooledRankedRow,
} from "@/components/PooledFundsRankedRows";
import {
  formatPooledAmount,
  pooledFundHref,
  sumPooledAmounts,
} from "@/lib/pooledFunds";

type ProfileKind = "contributor" | "organization";

/**
 * One "Pooled funds" section with a subsection for each portfolio (MPTF
 * Office, OCHA). Mounted only when pooled funds are enabled; the figures
 * never contribute to CEB totals.
 */
export function PooledFundsProfileSection({
  kind,
  name,
  year,
}: {
  kind: ProfileKind;
  name: string;
  year: number;
}) {
  const mptfIndex = usePooledFunds();
  const mptfYear = usePooledFundYear(year);
  const ochaIndex = useOchaFunds();
  const ochaYear = useOchaFundYear(year);
  const mptfFailed = !!(mptfIndex.error || mptfYear.error);
  const mptfReady = !mptfYear.loading && !!mptfIndex.value && !mptfFailed;
  const ochaFailed = !!(ochaIndex.error || ochaYear.error);
  const ochaReady = !ochaIndex.loading && !ochaYear.loading && !ochaFailed;
  const mptfRows =
    mptfReady && mptfYear.available
      ? mptfFundRows(kind, name, year, mptfIndex.value!, mptfYear.value)
      : [];
  const ochaRows =
    ochaReady && ochaYear.available && ochaIndex.value
      ? ochaFundRows(kind, name, year, ochaIndex.value, ochaYear.value)
      : [];
  // MPTF reports an unavailable year, a load or a failure; OCHA stays silent
  // for years outside its coverage.
  const mptfStatus = !mptfYear.available || !mptfReady;
  const ochaStatus = ochaYear.available && !ochaReady;
  if (!mptfStatus && !ochaStatus && !mptfRows.length && !ochaRows.length)
    return null;
  return (
    <section
      className="space-y-6 border-t border-border pt-6"
      data-pooled-funds-section
    >
      <FinancialPanelHeading>Pooled funds</FinancialPanelHeading>
      {mptfStatus ? (
        <section className="space-y-2" data-pooled-funds-profile>
          <FinancialPanelHeading subheading>
            Multi-Partner Trust Fund Office
          </FinancialPanelHeading>
          {!mptfYear.available ? (
            <>
              <p className="text-sm text-gray-600">
                Pooled fund data is unavailable for {year}.
              </p>
              <Link
                className="text-sm text-un-blue underline"
                href="/system/pooled-funds/"
              >
                Explore available years
              </Link>
            </>
          ) : (
            <p role="status" className="text-sm text-gray-600">
              {mptfFailed
                ? "Pooled fund data could not be loaded."
                : "Loading pooled fund data…"}
            </p>
          )}
        </section>
      ) : (
        mptfRows.length > 0 && (
          <MptfFundsProfile
            kind={kind}
            name={name}
            year={year}
            rows={mptfRows}
            snapshotAt={mptfYear.value?.snapshotAt}
          />
        )
      )}
      {(ochaStatus || ochaRows.length > 0) && (
        <OchaFundsProfileSection
          kind={kind}
          year={year}
          rows={ochaRows}
          status={
            ochaStatus
              ? ochaFailed
                ? "OCHA pooled fund data could not be loaded."
                : "Loading OCHA pooled fund data…"
              : undefined
          }
          snapshotAt={ochaYear.value?.snapshotAt}
          unnamedUnAgencies={
            ochaYear.value ? unnamedUnAgencyGrants(ochaYear.value.funds) : 0
          }
        />
      )}
    </section>
  );
}

function mptfFundRows(
  kind: ProfileKind,
  name: string,
  year: number,
  index: NonNullable<ReturnType<typeof usePooledFunds>["value"]>,
  data: ReturnType<typeof usePooledFundYear>["value"],
): PooledRankedRow[] {
  return groupPooledRows(
    Object.entries(data?.funds ?? {}).flatMap(([id, fund]) => {
      const matches =
        kind === "contributor"
          ? fund.contributors
              .filter((row) => row.portalName === name)
              .map((row) => row.deposit)
          : fund.organizations
              .filter((row) => row.portalName === name)
              .map((row) => row.netTransfers);
      return matches.length
        ? [
            {
              id,
              name: index.funds[id].name,
              amount: sumPooledAmounts(matches),
              href: pooledFundHref(id, year),
            },
          ]
        : [];
    }),
  );
}

function MptfFundsProfile({
  kind,
  name,
  year,
  rows,
  snapshotAt,
}: {
  kind: ProfileKind;
  name: string;
  year: number;
  rows: PooledRankedRow[];
  snapshotAt?: string;
}) {
  return (
    <section className="space-y-3" data-pooled-funds-profile>
      <FinancialPanelHeading subheading>
        Multi-Partner Trust Fund Office
      </FinancialPanelHeading>
      <FinancialPanelTotalRow
        label={
          kind === "contributor"
            ? "Contributions to pooled funds"
            : "Transfers from pooled funds"
        }
        value={formatPooledAmount(
          sumPooledAmounts(rows.map((row) => row.amount)),
        )}
      />
      <PooledFundsRankedRows key={`${kind}:${name}:${year}`} rows={rows} />
      <p className="text-sm text-gray-600">
        {kind === "contributor"
          ? "Cash deposits, before separately reported donor refunds."
          : "Transfers less refunds to the fund administrator."}{" "}
        Separate from CEB revenue and expenditure; these amounts must not be
        added to the CEB figures.
      </p>
      <div className="space-y-1">
        <Link
          className="inline-flex min-h-10 items-center text-sm text-un-blue underline"
          href={`/system/pooled-funds/?year=${year}`}
        >
          Explore pooled funds
        </Link>
        <a
          className="block text-xs text-gray-500 underline"
          href={`https://mptf.undp.org/analyze-all-${kind === "contributor" ? "contributions" : "projects"}`}
        >
          Source: Multi-Partner Trust Fund Office Gateway · {year} · snapshot{" "}
          {snapshotAt?.slice(0, 10)}
        </a>
      </div>
    </section>
  );
}
