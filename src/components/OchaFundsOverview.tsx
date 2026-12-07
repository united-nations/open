"use client";

import { useEffect, useState } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { useOchaFunds } from "@/hooks/useOchaFunds";
import {
  useDeepLink,
  navigateToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { parsePooledFundHash } from "@/lib/pooledFunds";
import { OCHA_METRICS } from "@/lib/ochaFunds";
import { YearSlider } from "@/components/YearSlider";
import { OchaFundsTreemap } from "@/components/OchaFundsTreemap";
import { OchaFundsTrendsChart } from "@/components/OchaFundsTrendsChart";
import { OchaFundsSidebar } from "@/components/OchaFundsSidebar";
import type { OchaMetric } from "@/types/ocha";

export function OchaFundsOverview() {
  const { value: data, error } = useOchaFunds();
  const [year, setYear] = useState<number | null>(null);
  const [metric, setMetric] = useState<OchaMetric>("allocations");
  const [search, setSearch] = useState("");
  const [fundType, setFundType] = useState("all");
  const [pending, setPending] = useDeepLink({
    hashPrefix: "fund",
    onNavigateAway: (): void => setPending(null),
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const requested = new URLSearchParams(window.location.search).get("year");
      if (requested && /^\d{4}$/.test(requested)) setYear(Number(requested));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!data)
    return (
      <p role="status" className="min-h-96 py-12 text-sm text-gray-600">
        {error
          ? "OCHA data could not be loaded. Please reload to try again."
          : "Loading OCHA pooled funds…"}
      </p>
    );
  const selectedYear = year ?? data.meta.years.at(-1)!;
  const annual = data.annual.find((row) => row.year === selectedYear);
  const selected = pending ? parsePooledFundHash(pending) : null;
  const changeYear = (value: number) => {
    setYear(value);
    const url = new URL(window.location.href);
    url.searchParams.set("year", String(value));
    window.history.replaceState(null, "", url);
  };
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
      {annual ? (
        <OchaFundsTreemap
          data={data}
          annual={annual}
          metric={metric}
          search={search}
          onSearch={setSearch}
          fundType={fundType}
          onFundType={setFundType}
          onYear={changeYear}
          onFund={(id) => navigateToSidebar("fund", `${id}@${selectedYear}`)}
        />
      ) : (
        <div className="space-y-4 py-6">
          <p role="status">OCHA data is unavailable for {selectedYear}.</p>
          <YearSlider
            years={data.meta.years}
            selectedYear={selectedYear}
            onChange={changeYear}
          />
        </div>
      )}
      <p className="mt-3 text-sm text-gray-600">
        {OCHA_METRICS[metric].note} Some humanitarian funds also appear in the
        Multi-Partner Trust Fund Office (MPTF Office) data. These figures must
        not be added to MPTF Office, CEB or Secretariat totals.
      </p>
      <OchaFundsTrendsChart data={data} metric={metric} />
      {selected && data.funds[selected.id] && (
        <OchaFundsSidebar
          key={`${selected.id}@${selected.year ?? selectedYear}`}
          data={data}
          fundId={selected.id}
          initialYear={selected.year ?? selectedYear}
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
