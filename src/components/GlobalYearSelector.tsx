"use client";

import { CalendarDays } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  FinancialPanelPeriodSelector,
  type FinancialPanelPeriodOption,
} from "@un-eosg/ui/components/financial-panel-parts";
import { YearPickerKeys } from "@/components/YearPickerKeys";
import {
  BUDGET_STAGES,
  STAGE_LABELS,
  cycleLabel,
  cycleMonths,
  setGlobalYear,
  useGlobalYear,
  useRequestedBudgetStage,
} from "@/lib/globalYear";
import { pageYears, stageYears, type YearKind } from "@/lib/pageYears";

/** The label of a calendar year on a page of this kind. */
export function yearLabel(year: number, kind: YearKind): string {
  return kind === "peacekeeping" ? cycleLabel(year) : String(year);
}

/**
 * The one year control of the data pages, at the end of the section tab row.
 * It lists the years of the current page, newest first. A selected year
 * without data on this page stays in the list, marked and not selectable.
 */
export function GlobalYearSelector() {
  const page = pageYears(usePathname());
  const year = useGlobalYear();
  // The stage the reader asked for: a year without it is marked, and the
  // page then shows another stage of that year (see effectiveStage).
  const stage = useRequestedBudgetStage();
  if (!page) return null;
  const withData = stageYears(page, stage);
  const listed = [...new Set([...page.years, year])].sort((a, b) => b - a);
  const options: FinancialPanelPeriodOption[] = listed.map((item) => {
    const missing = !page.years.includes(item);
    // Budget pages: a year with other stages only stays selectable.
    const otherStages =
      !missing && !withData.includes(item) && page.stages
        ? BUDGET_STAGES.filter((other) => page.stages![other].includes(item))
            .map((other) => STAGE_LABELS[other])
            .join(", ")
        : "";
    const descriptions = [
      page.kind === "peacekeeping" ? cycleMonths(item) : "",
      otherStages ? `${otherStages} only` : "",
    ].filter(Boolean);
    return {
      value: String(item),
      label: `${yearLabel(item, page.kind)}${missing ? " · no data" : ""}`,
      description: descriptions.join(" · ") || undefined,
      disabled: missing && item !== year,
    };
  });
  return (
    <div className="flex items-center gap-1.5">
      <CalendarDays
        aria-hidden
        className="size-4 text-gray-500 max-[359px]:hidden sm:hidden"
      />
      <span className="hidden text-sm text-gray-600 sm:inline">
        {page.kind === "peacekeeping" ? "Financial year" : "Year"}
      </span>
      <YearPickerKeys>
        <FinancialPanelPeriodSelector
          label="Year of the data on all pages"
          options={options}
          selected={String(year)}
          onChange={(value) => setGlobalYear(Number(value))}
          variant="pill"
        />
      </YearPickerKeys>
    </div>
  );
}
