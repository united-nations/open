"use client";

import { FinancialPanelSection } from "@un-eosg/ui/components/financial-panel-parts";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Src, SrcAggregate } from "@/components/sources/Sourced";
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import { loadStaticData, loadYearData } from "@/lib/data";
import { formatBudget } from "@/lib/entities";
import { isRouteEnabled } from "@/lib/navigation";
import { SEPARATE_BUDGET_SECTIONS } from "@/lib/separateBudgets";
import { fiscalYearFromEnd } from "@/lib/fiscalYears";
import { scopeCause } from "@/lib/secretariatPerimeter";
import { linkWithYear } from "@/lib/yearParam";
import {
  budgetBreakdown,
  type BudgetBreakdown,
  type SecretariatPpbCrosswalk,
} from "@/lib/secretariatBudgetBreakdown";
import {
  budgetNodeAggregate,
  budgetReferencesFrom,
} from "@/lib/sources/budgetSrc";
import { partsId } from "@/lib/sources/parts";
import type { BudgetData, BudgetFundingSource, BudgetNode } from "@/types";

const CROSSWALK_FILE = "secretariat-ppb-crosswalk.json";
const ALL_SOURCES: readonly BudgetFundingSource[] = [
  "regular_budget",
  "other_assessed",
  "extrabudgetary",
];
const FAQ_HREF = "/about/faq/#faq-secretariat-three-totals";

const REASONS: Record<string, ((year: number) => string) | null> = {
  peacekeeping: (year) =>
    `Peacekeeping budgets cover this entity (fiscal year ${fiscalYearFromEnd(year).label}). The programme budget does not show it.`,
  "no-unit": () =>
    "The programme budget does not show this entity as a budget unit.",
  unallocated: null,
};

interface Loaded {
  key: string;
  breakdown: BudgetBreakdown;
  ppbFile: string;
  /** The unit's children: the overlay's parts when the unit cites no operands. */
  children: BudgetNode[];
}

/**
 * "Budget report breakdown" in the Secretariat overview panel: the
 * subprogrammes of the entity's programme-budget unit. It is a second source
 * with its own basis, so it looks different on purpose: a tinted box with a
 * rule on the left (dashed lines mean "not explained" in the bridge), outlined
 * bars scaled only against each other, its own total, and a line that
 * compares the two totals when both include extrabudgetary money.
 */
export function SecretariatBudgetBreakdown({
  code,
  year,
  fundingSources = ALL_SOURCES,
  expenditureTotal,
}: {
  code: string;
  year: number;
  fundingSources?: readonly BudgetFundingSource[];
  /** The panel's headline total, with the same funding sources. */
  expenditureTotal: number;
}) {
  const sourcesKey = fundingSources.join("+");
  const key = `${code}|${year}|${sourcesKey}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadStaticData<SecretariatPpbCrosswalk>(CROSSWALK_FILE)
      .then(async (crosswalk) => {
        const block = crosswalk.years[String(year)];
        if (!block) {
          console.error(
            `Secretariat crosswalk: no year ${year} (entity ${code}). Run python/32-build_secretariat_ppb_crosswalk.py.`,
          );
          return {
            key,
            breakdown: { kind: "unavailable" } as const,
            ppbFile: "",
            children: [],
          };
        }
        const ppb = await loadYearData<BudgetData>(
          "budget-ppb-expenditure",
          year,
        );
        const sources = sourcesKey.split("+") as BudgetFundingSource[];
        const breakdown = budgetBreakdown(crosswalk, ppb, year, code, sources);
        if (breakdown.kind === "unavailable") {
          console.error(
            `Secretariat crosswalk ${year}: no entry for ${code}. Run python/32-build_secretariat_ppb_crosswalk.py.`,
          );
        }
        return {
          key,
          breakdown,
          ppbFile: block.ppbFile,
          children:
            breakdown.kind === "unit"
              ? ppb.nodes.filter((node) => node.parentId === breakdown.unit.id)
              : [],
        };
      })
      .then((result) => {
        if (!active) return;
        setLoaded(result);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(
          reason instanceof Error
            ? reason.message
            : "The budget report breakdown could not be loaded.",
        );
      });
    return () => {
      active = false;
    };
  }, [code, key, sourcesKey, year]);

  if (error) {
    return (
      <FinancialPanelSection heading="Budget report breakdown">
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      </FinancialPanelSection>
    );
  }
  if (!loaded || loaded.key !== key) {
    return (
      <FinancialPanelSection heading="Budget report breakdown">
        <p role="status" className="text-sm text-gray-500">
          Loading the budget report…
        </p>
      </FinancialPanelSection>
    );
  }
  const { breakdown, ppbFile, children } = loaded;
  if (breakdown.kind === "unavailable") {
    return (
      <FinancialPanelSection heading="Budget report breakdown">
        <p role="status" className="text-sm text-gray-600">
          No budget report breakdown is available for {year}.
        </p>
      </FinancialPanelSection>
    );
  }
  if (breakdown.kind === "none") {
    const line = REASONS[breakdown.reason];
    return line ? (
      <FinancialPanelSection heading="Budget report breakdown">
        <p className="text-sm text-gray-600">{line(year)}</p>
      </FinancialPanelSection>
    ) : null;
  }
  if (breakdown.kind === "shared") {
    return (
      <FinancialPanelSection heading="Budget report breakdown">
        <p className="text-sm text-gray-600">
          The budget report shows this entity together with others, in section{" "}
          {breakdown.sectionCode} ({breakdown.sectionLabel}).
        </p>
      </FinancialPanelSection>
    );
  }

  const { unit, rows, total, notItemized, document, sectionCode } = breakdown;
  const max = Math.max(0, ...rows.map((row) => row.amount), notItemized);
  const allSources = ALL_SOURCES.every((source) =>
    fundingSources.includes(source),
  );
  const unitFrom = `${ppbFile} nodes[id=${unit.id}].metricValues.expenditure`;
  const references = collectBudgetNodeSources(unit, "expenditure");
  const separate = SEPARATE_BUDGET_SECTIONS[sectionCode];
  const showFaq = isRouteEnabled("/about/faq");
  const showBudget = isRouteEnabled("/secretariat/programme-budget");
  // Without XB the two totals measure much less than the entity; no line.
  const compare = fundingSources.includes("extrabudgetary");
  const budgetHref = linkWithYear(
    "/secretariat/programme-budget/",
    typeof window === "undefined" ? "" : window.location.search,
    year,
    `#regular-budget=${encodeURIComponent(unit.id)}`,
  );

  return (
    <FinancialPanelSection heading="Budget report breakdown">
      <div className="rounded-r-md border-l-4 border-gray-400 bg-gray-50 p-3">
        <p className="mb-3 text-xs text-gray-600">
          Budget report{document ? `, ${document}` : ""}: {year} amounts as
          reported in the budget, section {sectionCode}. Budget basis, not
          audited.
        </p>
        {rows.length > 1 ? (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li
                key={row.ids.join("+")}
                className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_4.5rem] items-center gap-3 text-xs"
              >
                <span className="min-w-0 text-gray-800">
                  {row.code && /^\d+$/.test(row.code)
                    ? `${row.code}. ${row.label}`
                    : row.label}
                </span>
                <span
                  aria-hidden="true"
                  className="h-2 rounded-sm border border-gray-500"
                  style={{
                    width: `${max > 0 ? Math.max(0, row.amount / max) * 100 : 0}%`,
                  }}
                />
                <Src
                  kind="data"
                  from={`${ppbFile} nodes[id=${row.ids.join(", ")}].metricValues.expenditure (selected funding sources)`}
                  className="text-end text-gray-800 tabular-nums"
                >
                  {formatBudget(row.amount)}
                </Src>
              </li>
            ))}
            {Math.abs(notItemized) >= 0.5 && (
              <li className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_4.5rem] items-center gap-3 text-xs">
                <span className="text-gray-600">Not itemized</span>
                <span aria-hidden="true" />
                <span className="text-end text-gray-600 tabular-nums">
                  {formatBudget(notItemized)}
                </span>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-xs text-gray-600">
            The budget report shows this unit as one amount.
          </p>
        )}
        <p className="mt-3 flex items-baseline justify-between gap-4 border-t border-gray-300 pt-2 text-sm font-medium text-gray-900">
          <span>Budget report total</span>
          {allSources && Math.abs(total - unit.amount) < 0.5 ? (
            <SrcAggregate
              partsId={partsId(
                "budget-node",
                "secretariat-breakdown",
                unit.id,
                total,
              )}
              from={`${unitFrom} · ${budgetReferencesFrom(references)}`}
              build={() => budgetNodeAggregate(unit, "expenditure", children)}
              className="tabular-nums"
            >
              {formatBudget(total)}
            </SrcAggregate>
          ) : (
            <Src
              kind="data"
              from={`${unitFrom} (selected funding sources) · ${budgetReferencesFrom(references)}`}
              className="tabular-nums"
            >
              {formatBudget(total)}
            </Src>
          )}
        </p>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-gray-600">
        {compare && (
          <>
            Budget report {formatBudget(total)} · Expenditure{" "}
            {formatBudget(expenditureTotal)}.{" "}
            {separate
              ? `The budget report includes the extrabudgetary money of ${separate}. The Secretariat overview counts only its regular-budget grant.`
              : scopeCause(code)}{" "}
          </>
        )}
        {showFaq && (
          <Link href={FAQ_HREF} className="text-un-blue-text underline">
            Why the figures differ
          </Link>
        )}
        {showFaq && showBudget && " · "}
        {showBudget && (
          <Link href={budgetHref} className="text-un-blue-text underline">
            Open in Programme budget
          </Link>
        )}
      </p>
    </FinancialPanelSection>
  );
}
