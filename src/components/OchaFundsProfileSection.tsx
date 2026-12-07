"use client";

import Link from "next/link";
import {
  FinancialPanelHeading,
  FinancialPanelTotalRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import { useOchaFundYear, useOchaFunds } from "@/hooks/useOchaFunds";
import { PooledFundsRankedRows } from "@/components/PooledFundsRankedRows";
import { ochaFundHref, OCHA_SOURCE, sumOchaAmounts } from "@/lib/ochaFunds";
import { formatPooledAmount } from "@/lib/pooledFunds";

export function OchaFundsProfileSection({
  kind,
  name,
  year,
}: {
  kind: "contributor" | "organization";
  name: string;
  year: number;
}) {
  const index = useOchaFunds();
  const resource = useOchaFundYear(year);
  if (!resource.available) return null;
  if (index.loading || resource.loading || index.error || resource.error)
    return (
      <section className="space-y-2" data-ocha-funds-profile>
        <FinancialPanelHeading>OCHA pooled funds</FinancialPanelHeading>
        <p role="status" className="text-sm text-gray-600">
          {index.error || resource.error
            ? "OCHA pooled fund data could not be loaded."
            : "Loading OCHA pooled fund data…"}
        </p>
      </section>
    );
  const rows = Object.entries(resource.value?.funds ?? {}).flatMap(
    ([id, fund]) => {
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
              name: index.value!.funds[id].name,
              amount: sumOchaAmounts(amounts),
              href: ochaFundHref(id, year),
            },
          ]
        : [];
    },
  );
  if (!rows.length) return null;
  return (
    <section className="space-y-3" data-ocha-funds-profile>
      <FinancialPanelHeading>OCHA pooled funds</FinancialPanelHeading>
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
        title="Funds"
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
      <Link
        className="inline-flex min-h-10 items-center text-sm text-un-blue underline"
        href={`/system/pooled-funds/ocha/?year=${year}`}
      >
        Explore OCHA pooled funds
      </Link>
      <a className="block text-xs text-gray-500 underline" href={OCHA_SOURCE}>
        Source: OCHA Pooled Funds Data Hub · {year} · snapshot{" "}
        {resource.value?.snapshotAt.slice(0, 10)}
      </a>
    </section>
  );
}
