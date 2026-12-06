"use client";
import manifest from "../../public/data/manifest.json";

import { useEffect, useId, useLayoutEffect, useState } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { BudgetTreemap } from "@/components/BudgetTreemap";
import { ChartAbout } from "@/components/notes/ChartAbout";
import {
  FundingSourcePills,
  toggleFundingSource,
} from "@/components/FundingSourcePills";
import { Switch } from "@/components/ui/switch";
import { YearSlider } from "@/components/YearSlider";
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
import { yearFromSearch } from "@/lib/yearParam";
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

const METRIC_YEARS: Record<BudgetMetricKey, number[]> = {
  proposed: manifest.budgetPpbProposed.years,
  approved: manifest.budgetPpbApproved.years,
  expenditure: manifest.budgetPpb.years,
};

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
  const [active, setActive] = useState<BudgetFundingSource[]>([
    "regular_budget",
  ]);
  const [metric, setMetric] = useState<BudgetMetricKey>("expenditure");
  const [year, setYear] = useState(manifest.budgetPpb.default);
  const [grouping, setGrouping] = useState<PpbGrouping>("entity");
  const [separate, setSeparate] = useState<SeparateBudgets>("include");
  const separateId = useId();

  // ?year= and ?separate= from the URL. A layout effect runs before the
  // browser paints, so the page does not show the default state first. The
  // static HTML has the defaults, so reading during render would not hydrate.
  useLayoutEffect(() => {
    const search = window.location.search;
    const linkedYear = yearFromSearch(search, METRIC_YEARS.expenditure);
    const linkedSeparate = separateFromSearch(search);
    const nextYear = linkedYear ?? manifest.budgetPpb.default;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one URL read before paint
    if (linkedYear !== undefined) setYear(linkedYear);
    if (linkedSeparate === "exclude") {
      setSeparate("exclude");
      // The choice shows only with extrabudgetary money, so turn it on.
      if (fundingSourcesForYear(nextYear).includes("extrabudgetary"))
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

  const selectYear = (nextYear: number) => {
    setYear(nextYear);
    const nextMetric = metric;
    if (nextMetric !== "expenditure") setActive(["regular_budget"]);
    else
      setActive((current) => {
        const available = current.filter((source) =>
          fundingSourcesForYear(nextYear).includes(source),
        );
        return available.length ? available : ["regular_budget"];
      });
  };

  const selectMetric = (nextMetric: BudgetMetricKey) => {
    setMetric(nextMetric);
    const availableYears = METRIC_YEARS[nextMetric];
    if (!availableYears.includes(year)) {
      setYear(
        availableYears.reduce((closest, candidate) =>
          Math.abs(candidate - year) < Math.abs(closest - year)
            ? candidate
            : closest,
        ),
      );
    }
    if (nextMetric !== "expenditure") setActive(["regular_budget"]);
    else
      setActive((current) => {
        const available = current.filter((source) =>
          fundingSourcesForYear(year).includes(source),
        );
        return available.length ? available : ["regular_budget"];
      });
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl
          label="Budget metric"
          value={metric}
          onValueChange={(value) => {
            const nextMetric = METRICS.find((item) => item.key === value)?.key;
            if (nextMetric) selectMetric(nextMetric);
          }}
          options={METRICS.map((item) => ({
            value: item.key,
            label: item.label,
            description: item.description,
          }))}
        />
        <FundingSourcePills
          neutral
          selected={active}
          sources={
            metric === "expenditure"
              ? fundingSourcesForYear(year)
              : BUDGET_FUNDING_SOURCES
          }
          disabled={metric !== "expenditure"}
          explanations={
            metric !== "expenditure"
              ? {
                  regular_budget: "This view covers the regular budget.",
                  other_assessed:
                    "This funding source is available only in the expenditure view of this chart.",
                  extrabudgetary:
                    "This funding source is available only in the expenditure view of this chart.",
                }
              : undefined
          }
          onToggle={(source) =>
            setActive((current) => toggleFundingSource(current, source))
          }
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
        <ChartAbout chart="programme-budget" year={year}>
          {showSeparate
            ? excludeSeparate
              ? `Leaves out the extrabudgetary expenditure of ${SEPARATE_NAMES}; their own budgets and accounts cover it. Their regular-budget grants stay, as in the Secretariat overview.`
              : `Includes the extrabudgetary expenditure of ${SEPARATE_NAMES}. Each of them also has its own budget and accounts.`
            : undefined}
        </ChartAbout>
      </div>

      <BudgetTreemap
        yearControl={
          <YearSlider
            years={METRIC_YEARS[metric]}
            selectedYear={year}
            onChange={selectYear}
          />
        }
        dataset={DATASETS[metric]}
        hashPrefix="regular-budget"
        activeFundingSources={active}
        metric={metric}
        selectedYear={year}
        availableYears={METRIC_YEARS[metric]}
        showYearSelector={false}
        headlineFundingSource="regular_budget"
        ppbGrouping={grouping}
        onPpbGroupingChange={setGrouping}
        excludeSeparateBudgets={excludeSeparate}
      />
    </div>
  );
}
