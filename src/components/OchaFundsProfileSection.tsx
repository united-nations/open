"use client";

import Link from "next/link";
import {
  FinancialPanelHeading,
  FinancialPanelTotalRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import type { useOchaFundYear, useOchaFunds } from "@/hooks/useOchaFunds";
import {
  PooledFundsRankedRows,
  type PooledRankedRow,
} from "@/components/PooledFundsRankedRows";
import { ochaFundHref, OCHA_SOURCE, sumOchaAmounts } from "@/lib/ochaFunds";
import { formatPooledAmount } from "@/lib/pooledFunds";

type ProfileKind = "contributor" | "organization";

/** The profile's OCHA rows: paid contributions or project allocations by fund. */
export function ochaFundRows(
  kind: ProfileKind,
  name: string,
  year: number,
  index: NonNullable<ReturnType<typeof useOchaFunds>["value"]>,
  data: ReturnType<typeof useOchaFundYear>["value"],
): PooledRankedRow[] {
  return Object.entries(data?.funds ?? {}).flatMap(([id, fund]) => {
    const amounts =
      kind === "contributor"
        ? fund.contributors
            .filter((row) => row.portalName === name)
            .map((row) => row.paid)
        : fund.organizations
            .filter((row) => row.portalName === name)
            .map((row) => row.amount);
    return amounts.length
      ? [
          {
            id,
            name: index.funds[id].name,
            amount: sumOchaAmounts(amounts),
            href: ochaFundHref(id, year),
          },
        ]
      : [];
  });
}

/** OCHA subsection of the profile's "Pooled funds" section. */
export function OchaFundsProfileSection({
  kind,
  year,
  rows,
  status,
  snapshotAt,
}: {
  kind: ProfileKind;
  year: number;
  rows: PooledRankedRow[];
  /** Loading or failure message, shown instead of the figures. */
  status?: string;
  snapshotAt?: string;
}) {
  if (status)
    return (
      <section className="space-y-2" data-ocha-funds-profile>
        <FinancialPanelHeading subheading>
          OCHA pooled funds
        </FinancialPanelHeading>
        <p role="status" className="text-sm text-gray-600">
          {status}
        </p>
      </section>
    );
  if (!rows.length) return null;
  return (
    <section className="space-y-3" data-ocha-funds-profile>
      <FinancialPanelHeading subheading>
        OCHA pooled funds
      </FinancialPanelHeading>
      <FinancialPanelTotalRow
        label={
          kind === "contributor"
            ? "Paid contributions to OCHA funds"
            : "Project allocations from OCHA funds"
        }
        value={formatPooledAmount(
          sumOchaAmounts(rows.map((row) => row.amount)),
        )}
      />
      <PooledFundsRankedRows
        rows={rows}
        color={kind === "contributor" ? "#009edb" : "#bb663c"}
      />
      <p className="text-sm text-gray-600">
        {kind === "contributor"
          ? "Paid contributions by fiscal year; outstanding pledges are excluded."
          : "Allocations by allocation year; these are not expenditure or recognized revenue."}{" "}
        These amounts overlap with other financial sources and must not be added
        to MPTF Office or CEB totals.
      </p>
      <div className="space-y-1">
        <Link
          className="inline-flex min-h-10 items-center text-sm text-un-blue underline"
          href={`/system/pooled-funds/ocha/?year=${year}`}
        >
          Explore OCHA pooled funds
        </Link>
        <a className="block text-xs text-gray-500 underline" href={OCHA_SOURCE}>
          Source: OCHA Pooled Funds Data Hub · {year} · snapshot{" "}
          {snapshotAt?.slice(0, 10)}
        </a>
      </div>
    </section>
  );
}
