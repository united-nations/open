"use client";

import { useState } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { usePooledFunds } from "@/hooks/usePooledFunds";
import {
  useDeepLink,
  clearSidebarHash,
  navigateToSidebar,
} from "@/hooks/useDeepLink";
import { parsePooledFundHash, POOLED_FUND_METRICS } from "@/lib/pooledFunds";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { PooledFundsTreemap } from "@/components/PooledFundsTreemap";
import { PooledFundsTrendsChart } from "@/components/PooledFundsTrendsChart";
import { PooledFundsSidebar } from "@/components/PooledFundsSidebar";
import type { PooledFundMetric } from "@/types";

export function PooledFundsOverview() {
  const { value: data, error } = usePooledFunds();
  const year = useGlobalYear();
  const [metric, setMetric] = useState<PooledFundMetric>("deposits");
  const [search, setSearch] = useState("");
  const [typology, setTypology] = useState("all");
  const [pending, setPending] = useDeepLink({
    hashPrefix: "fund",
    onNavigateAway: (): void => setPending(null),
  });
  if (!data)
    return (
      <p role="status" className="min-h-96 py-12 text-sm text-gray-600">
        {error
          ? "Pooled fund data could not be loaded. Please reload to try again."
          : "Loading pooled funds…"}
      </p>
    );
  const hasYear = data.meta.years.includes(year);
  const annual = data.annual.find((row) => row.year === year);
  if (hasYear && !annual)
    throw new Error(
      `MPTF index lists ${year} but has no annual summary for it`,
    );
  const selected = pending ? parsePooledFundHash(pending) : null;
  const close = () => {
    setPending(null);
    clearSidebarHash();
  };
  return (
    <>
      <div className="mb-3">
        <SegmentedControl
          label="Pooled fund measure"
          value={metric}
          onValueChange={(value) => setMetric(value as PooledFundMetric)}
          options={Object.entries(POOLED_FUND_METRICS).map(([value, item]) => ({
            value,
            label: item.shortLabel,
            description: item.note,
          }))}
        />
      </div>
      {annual && hasYear ? (
        <PooledFundsTreemap
          data={data}
          annual={annual}
          metric={metric}
          search={search}
          onSearch={setSearch}
          typology={typology}
          onTypology={setTypology}
          onFund={(id) => navigateToSidebar("fund", `${id}@${year}`)}
        />
      ) : (
        <YearNotice
          year={year}
          years={data.meta.years}
          what="Multi-Partner Trust Fund Office data"
        />
      )}
      <p className="mt-3 text-sm text-gray-600">
        {POOLED_FUND_METRICS[metric].note} These measures are separate from CEB
        and Secretariat figures and must not be added to them.
      </p>
      <PooledFundsTrendsChart data={data} metric={metric} />
      {selected && data.funds[selected.id] && (
        <PooledFundsSidebar
          key={`${selected.id}@${selected.year ?? year}`}
          data={data}
          fundId={selected.id}
          initialYear={selected.year ?? year}
          onClose={close}
        />
      )}
      {selected && !data.funds[selected.id] && (
        <p role="status" className="mt-4 text-sm text-gray-600">
          This fund is not present in the MPTF source snapshots.
        </p>
      )}
    </>
  );
}
