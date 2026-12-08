"use client";
import manifest from "../../public/data/manifest.json";

import { useEffect, useId, useLayoutEffect, useState } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { BudgetTreemap } from "@/components/BudgetTreemap";
import { ColorKeyDisclosure } from "@/components/ColorKeyDisclosure";
import { ChartAbout } from "@/components/notes/ChartAbout";
import { toggleFundingSource } from "@/components/FundingSourcePills";
import { Switch } from "@/components/ui/switch";
import {
  BUDGET_FUNDING_SOURCES,
  type BudgetFundingSource,
  type PpbGrouping,
} from "@/lib/budgetGroupings";
import {
  SEPARATE_BUDGET_SECTIONS,
  separateFromSearch,
  withSeparate,
  type SeparateBudgets,
} from "@/lib/separateBudgets";
import {
  setBudgetStage,
  useBudgetStage,
  useGlobalYear,
} from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import type { BudgetMetricKey } from "@/types";

const SEPARATE_NAMES = Object.values(SEPARATE_BUDGET_SECTIONS).join(", ");
// The switch removes only their extrabudgetary expenditure, never the
// regular-budget grant: the same scope as the Secretariat overview.
const SEPARATE_LABEL =
  "Leave out the extrabudgetary expenditure of UNHCR, UNRWA and UN-Women";

const METRICS: Array<{
  key: BudgetMetricKey;
  label: string;
  description: string;
}> = [
  {
    key: "proposed",
    label: "Proposed",
    description: "Regular-budget proposal for the selected budget year.",
  },
  {
    key: "approved",
    label: "Approved",
    description:
      "Approved or appropriated regular budget, reported in the following PPB edition.",
  },
  {
    key: "expenditure",
    label: "Expenditure",
    description:
      "Actual expenditure reported two PPB editions after the selected budget year.",
  },
];

const PAGE_STAGES = pageYears("/secretariat/programme-budget")?.stages;
if (!PAGE_STAGES)
  throw new Error("pageYears: no stages for /secretariat/programme-budget");
/** Calendar years with figures, per stage. */
const METRIC_YEARS: Record<BudgetMetricKey, number[]> = PAGE_STAGES;

const DATASETS: Record<
  BudgetMetricKey,
  "budget-ppb-proposed" | "budget-ppb-approved" | "budget-ppb-expenditure"
> = {
  proposed: "budget-ppb-proposed",
  approved: "budget-ppb-approved",
  expenditure: "budget-ppb-expenditure",
};

const fundingSourcesForYear = (year: number) =>
  BUDGET_FUNDING_SOURCES.filter(
    (source) =>
      (manifest.budgetPpb.fundingSourcesByYear as Record<string, string[]>)[
        String(year)
      ]?.includes(source) ?? true,
  );

export function RegularBudgetView() {
  const [selected, setActive] = useState<BudgetFundingSource[]>([
    "regular_budget",
  ]);
  const metric: BudgetMetricKey = useBudgetStage();
  const year = useGlobalYear();
  // Proposed and approved figures cover the regular budget only; expenditure
  // shows the selected sources that the year reports.
  const yearSources = fundingSourcesForYear(year);
  const available =
    metric === "expenditure"
      ? selected.filter((source) => yearSources.includes(source))
      : [];
  const active: BudgetFundingSource[] = available.length
    ? available
    : ["regular_budget"];
  const [grouping, setGrouping] = useState<PpbGrouping>("entity");
  const [separate, setSeparate] = useState<SeparateBudgets>("include");
  const [fundingKeyActive, setFundingKeyActive] = useState(false);
  const separateId = useId();

  // ?separate= from the URL. A layout effect runs before the browser paints,
  // so the page does not show the default state first. The static HTML has
  // the defaults, so reading during render would not hydrate.
  useLayoutEffect(() => {
    if (separateFromSearch(window.location.search) === "exclude") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one URL read before paint
      setSeparate("exclude");
      // The choice shows only with extrabudgetary money, so turn it on. A year
      // without extrabudgetary figures leaves it out (see `active`).
      setActive((current) =>
        current.includes("extrabudgetary")
          ? current
          : [...current, "extrabudgetary"],
      );
    }
  }, []);

  // The choice matters only where the chart shows extrabudgetary expenditure.
  const showSeparate =
    metric === "expenditure" && active.includes("extrabudgetary");
  const excludeSeparate = showSeparate && separate === "exclude";

  // The URL shows what the chart shows: no key while the toggle is hidden.
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const next = withSeparate(
      `${pathname}${search}${hash}`,
      excludeSeparate ? "exclude" : "include",
    );
    if (next !== `${pathname}${search}${hash}`)
      window.history.replaceState(window.history.state, "", next);
  }, [excludeSeparate]);

  return (
    <div>
      {/* Without figures for the year and stage, the chart and an open
          panel show a StageNotice; the panel stays open. */}
      <BudgetTreemap
        toolbarControls={
          <SegmentedControl
            label="Budget metric"
            value={metric}
            onValueChange={(value) => {
              const nextMetric = METRICS.find(
                (item) => item.key === value,
              )?.key;
              if (nextMetric) setBudgetStage(nextMetric);
            }}
            // A stage without figures for the year stays selectable: the chart
            // then names the years and stages that have figures.
            options={METRICS.map((item) => {
              const missing = !METRIC_YEARS[item.key].includes(year);
              return {
                value: item.key,
                label: missing ? `${item.label} · no data` : item.label,
                description: missing
                  ? `No ${item.label} figures for ${year}.`
                  : item.description,
              };
            })}
          />
        }
        filterRow={
          <div
            role="group"
            aria-label="Filters"
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            <ColorKeyDisclosure
              title="Funding sources"
              showLabel="Color by funding source"
              hideLabel="Back to budget parts"
              note="The budget is colored by funding source while this key is open. Close it to color it by programme budget part again."
              onActiveChange={setFundingKeyActive}
              items={(metric === "expenditure"
                ? fundingSourcesForYear(year)
                : BUDGET_FUNDING_SOURCES
              ).map((source) => {
                const disabled =
                  metric !== "expenditure" && source !== "regular_budget";
                return {
                  key: source,
                  label: fundingSources[source].label,
                  explanation: disabled
                    ? `${fundingSources[source].explanation} Shown only in the Expenditure view.`
                    : fundingSources[source].explanation,
                  color: fundingSources[source].color,
                  selected: active.includes(source),
                  disabled,
                  onToggle: () =>
                    setActive(toggleFundingSource(active, source)),
                };
              })}
            />
            {showSeparate && (
              <div className="flex items-center gap-2">
                <Switch
                  id={separateId}
                  checked={separate === "exclude"}
                  onCheckedChange={(checked) =>
                    setSeparate(checked ? "exclude" : "include")
                  }
                />
                <label
                  htmlFor={separateId}
                  className="cursor-pointer text-sm text-gray-700"
                >
                  {SEPARATE_LABEL}
                </label>
              </div>
            )}
            <div className="ms-auto">
              <ChartAbout chart="programme-budget" year={year}>
                {showSeparate
                  ? excludeSeparate
                    ? `Leaves out the extrabudgetary expenditure of ${SEPARATE_NAMES}; their own budgets and accounts cover it. Their regular-budget grants stay, as in the Secretariat overview.`
                    : `Includes the extrabudgetary expenditure of ${SEPARATE_NAMES}. Each of them also has its own budget and accounts.`
                  : undefined}
              </ChartAbout>
            </div>
          </div>
        }
        dataset={DATASETS[metric]}
        hashPrefix="regular-budget"
        activeFundingSources={active}
        metric={metric}
        selectedYear={year}
        availableYears={METRIC_YEARS[metric]}
        stage={metric}
        stages={METRIC_YEARS}
        headlineFundingSource="regular_budget"
        ppbGrouping={grouping}
        onPpbGroupingChange={setGrouping}
        excludeSeparateBudgets={excludeSeparate}
        fundingKeyActive={fundingKeyActive}
      />
    </div>
  );
}
