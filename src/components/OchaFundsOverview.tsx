"use client";

import { useState } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { useOchaFunds } from "@/hooks/useOchaFunds";
import {
  useDeepLink,
  navigateToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { parsePooledFundHash } from "@/lib/pooledFunds";
import { OCHA_METRICS } from "@/lib/ochaFunds";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { OchaFundsTreemap } from "@/components/OchaFundsTreemap";
import { OchaFundsTrendsChart } from "@/components/OchaFundsTrendsChart";
import { OchaFundsSidebar } from "@/components/OchaFundsSidebar";
import type { OchaMetric } from "@/types/ocha";

export function OchaFundsOverview() {
  const { value: data, error } = useOchaFunds();
  const year = useGlobalYear();
  const [metric, setMetric] = useState<OchaMetric>("allocations");
  const [search, setSearch] = useState("");
  const [fundType, setFundType] = useState("all");
  const [pending, setPending] = useDeepLink({
    hashPrefix: "fund",
    onNavigateAway: (): void => setPending(null),
  });
  if (!data)
    return (
      <p role="status" className="min-h-96 py-12 text-sm text-gray-600">
        {error
          ? "OCHA data could not be loaded. Please reload to try again."
          : "Loading OCHA pooled funds…"}
      </p>
    );
  const hasYear = data.meta.years.includes(year);
  const annual = data.annual.find((row) => row.year === year);
  if (hasYear && !annual)
    throw new Error(
      `OCHA index lists ${year} but has no annual summary for it`,
    );
  const selected = pending ? parsePooledFundHash(pending) : null;
  return (
    <>
      <div className="mb-3">
        <SegmentedControl
          label="OCHA fund measure"
          value={metric}
          onValueChange={(value) => setMetric(value as OchaMetric)}
          options={Object.entries(OCHA_METRICS).map(([value, item]) => ({
            value,
            label: item.label,
            description: item.note,
          }))}
        />
      </div>
      {annual && hasYear ? (
        <OchaFundsTreemap
          data={data}
          annual={annual}
          metric={metric}
          search={search}
          onSearch={setSearch}
          fundType={fundType}
          onFundType={setFundType}
          onFund={(id) => navigateToSidebar("fund", `${id}@${year}`)}
        />
      ) : (
        <YearNotice
          year={year}
          years={data.meta.years}
          what="OCHA pooled fund data"
        />
      )}
      <p className="mt-3 text-sm text-gray-600">
        {OCHA_METRICS[metric].note} Some humanitarian funds also appear in the
        Multi-Partner Trust Fund Office (MPTF Office) data. These figures must
        not be added to MPTF Office, CEB or Secretariat totals.
      </p>
      <OchaFundsTrendsChart data={data} metric={metric} />
      {selected && data.funds[selected.id] && (
        <OchaFundsSidebar
          key={`${selected.id}@${selected.year ?? year}`}
          data={data}
          fundId={selected.id}
          initialYear={selected.year ?? year}
          onClose={() => {
            setPending(null);
            clearSidebarHash();
          }}
        />
      )}
      {selected && !data.funds[selected.id] && (
        <p role="status" className="mt-4 text-sm text-gray-600">
          This fund is not present in the OCHA datasets.
        </p>
      )}
    </>
  );
}
