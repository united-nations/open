"use client";

import { useEffect, useState } from "react";
import { formatBudget } from "@un-eosg/ui/format-budget";
import { ChartHeading } from "@/components/ContentHeading";
import { loadYearData } from "@/lib/data";
import { BUDGET_STAGES, STAGE_LABELS, useGlobalYear } from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import { budgetPartStyles } from "@/lib/secretariatGroupings";
import type { BudgetData, BudgetMetricKey, BudgetNode } from "@/types";

const PAGE_STAGES = pageYears("/secretariat/programme-budget")?.stages;
if (!PAGE_STAGES)
  throw new Error("pageYears: no stages for /secretariat/programme-budget");
const STAGE_YEARS: Record<BudgetMetricKey, number[]> = PAGE_STAGES;

/** Proposal first, then approval, then expenditure: the order of the cycle. */
const COLUMNS: BudgetMetricKey[] = [...BUDGET_STAGES].reverse();

interface Row {
  id: string;
  tier: "part" | "section";
  label: string;
  values: Partial<Record<BudgetMetricKey, number>>;
}

/** Regular-budget amount of a node in one stage file; undefined if not printed. */
function regularBudget(node: BudgetNode, stage: BudgetMetricKey) {
  return (
    node.metricValues?.[stage]?.regular_budget ?? node.values?.regular_budget
  );
}

/** "29A" → [29, "A"], for the order of the budget document. */
function sectionKey(code: string | null): [number, string] {
  const match = /^(\d+)(.*)$/.exec(code ?? "");
  if (!match) throw new Error(`Programme budget: section code ${code}`);
  return [Number(match[1]), match[2]];
}

function partOrder(node: BudgetNode) {
  const order = budgetPartStyles[node.code ?? ""]?.order;
  if (order === undefined)
    throw new Error(`Programme budget: unknown part ${node.code}`);
  return order;
}

/** Parts and sections of every stage file, in the order of the budget document. */
function buildRows(files: Partial<Record<BudgetMetricKey, BudgetData>>) {
  const parts = new Map<string, BudgetNode>();
  const sections = new Map<string, BudgetNode>();
  const rows = new Map<string, Row>();
  const totals: Partial<Record<BudgetMetricKey, number>> = {};
  for (const stage of COLUMNS) {
    const file = files[stage];
    if (!file) continue;
    for (const node of file.nodes) {
      if (node.parentId === null) {
        totals[stage] = regularBudget(node, stage);
        continue;
      }
      if (node.tier !== "part" && node.tier !== "section") continue;
      (node.tier === "part" ? parts : sections).set(node.id, node);
      const row = rows.get(node.id) ?? {
        id: node.id,
        tier: node.tier,
        label:
          node.tier === "part"
            ? `Part ${node.code}: ${node.label}`
            : `Section ${node.code}: ${node.label}`,
        values: {},
      };
      row.values[stage] = regularBudget(node, stage);
      rows.set(node.id, row);
    }
  }
  const ordered: Row[] = [];
  for (const part of [...parts.values()].sort(
    (a, b) => partOrder(a) - partOrder(b),
  )) {
    ordered.push(rows.get(part.id)!);
    const children = [...sections.values()]
      .filter((section) => section.parentId === part.id)
      .sort((a, b) => {
        const [na, sa] = sectionKey(a.code);
        const [nb, sb] = sectionKey(b.code);
        return na - nb || sa.localeCompare(sb);
      });
    for (const section of children) ordered.push(rows.get(section.id)!);
  }
  return { rows: ordered, totals };
}

function Amount({ value }: { value: number | undefined }) {
  return value === undefined ? (
    <span className="text-gray-400" title="No figure in the document">
      –
    </span>
  ) : (
    <>{formatBudget(value)}</>
  );
}

/**
 * The regular budget of the selected year by part and section, in the order
 * of the budget document, with proposed, approved and expenditure side by
 * side (each from the edition of the proposed programme budget that reports
 * it).
 */
export function ProgrammeBudgetSectionTable() {
  const year = useGlobalYear();
  const stages = COLUMNS.filter((stage) => STAGE_YEARS[stage].includes(year));
  const key = `${year}:${stages.join("+")}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    files?: Partial<Record<BudgetMetricKey, BudgetData>>;
    error?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all(
      stages.map(
        async (stage) =>
          [
            stage,
            await loadYearData<BudgetData>(`budget-ppb-${stage}`, year),
          ] as const,
      ),
    ).then(
      (entries) => {
        if (active) setLoaded({ key, files: Object.fromEntries(entries) });
      },
      (error: unknown) => {
        console.error(error);
        if (active)
          setLoaded({
            key,
            error: `The programme budget for ${year} could not be loaded.`,
          });
      },
    );
    return () => {
      active = false;
    };
    // `stages` follows from `year`; `key` names both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (stages.length === 0) return null;
  const current = loaded?.key === key ? loaded : null;
  const table = current?.files ? buildRows(current.files) : null;

  return (
    <section aria-labelledby="programme-budget-sections" className="mt-10">
      <ChartHeading id="programme-budget-sections" className="mb-1">
        Regular budget {year} by section
      </ChartHeading>
      <p className="mb-3 text-sm text-gray-600">
        In the order of the budget document. Amounts are gross: they include
        Part XIV, Staff assessment. A dash means the document has no figure for
        that row.
      </p>
      {current?.error ? (
        <p role="alert" className="text-sm text-red-700">
          {current.error}
        </p>
      ) : !table ? (
        <p role="status" className="text-sm text-gray-500">
          Loading…
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full max-w-4xl border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-300 text-left text-gray-600">
                <th scope="col" className="py-2 pe-2 font-medium">
                  Part or section
                </th>
                {stages.map((stage) => {
                  const document =
                    current?.files?.[stage]?.meta.metrics?.[stage]
                      ?.sourceDocument;
                  return (
                    <th
                      key={stage}
                      scope="col"
                      className="py-2 ps-2 text-right font-medium whitespace-nowrap"
                    >
                      {STAGE_LABELS[stage]}
                      {document && (
                        <span className="block text-xs font-normal text-gray-500">
                          {document}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr
                  key={row.id}
                  className={
                    row.tier === "part"
                      ? "border-t border-gray-200 bg-gray-50 font-medium text-gray-900"
                      : "text-gray-700"
                  }
                >
                  <th
                    scope="row"
                    className={`py-1.5 pe-2 text-left ${row.tier === "section" ? "ps-3 font-normal sm:ps-5" : "ps-1 font-medium"}`}
                  >
                    {row.label}
                  </th>
                  {stages.map((stage) => (
                    <td
                      key={stage}
                      className="py-1.5 ps-2 text-right whitespace-nowrap tabular-nums"
                    >
                      <Amount value={row.values[stage]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-gray-300 font-semibold text-gray-900">
                <th scope="row" className="py-2 ps-1 pe-2 text-left">
                  Total (gross)
                </th>
                {stages.map((stage) => (
                  <td
                    key={stage}
                    className="py-2 ps-2 text-right whitespace-nowrap tabular-nums"
                  >
                    <Amount value={table.totals[stage]} />
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
