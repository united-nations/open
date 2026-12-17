"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { formatBudget } from "@un-eosg/ui/format-budget";
import { ChartHeading } from "@/components/ContentHeading";
import { loadYearData } from "@/lib/data";
import { BUDGET_STAGES, STAGE_LABELS, useGlobalYear } from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import {
  comparePartCodes,
  compareSectionCodes,
} from "@/lib/programmeBudgetOrder";
import type { BudgetData, BudgetMetricKey, BudgetNode } from "@/types";

const PAGE_STAGES = pageYears("/secretariat/programme-budget")?.stages;
if (!PAGE_STAGES)
  throw new Error("pageYears: no stages for /secretariat/programme-budget");
const STAGE_YEARS: Record<BudgetMetricKey, number[]> = PAGE_STAGES;

/** Proposal first, then approval, then expenditure: the order of the cycle. */
const COLUMNS: BudgetMetricKey[] = [...BUDGET_STAGES].reverse();

/**
 * Whether a horizontally scrolling box has content to the left or right of
 * what is visible: the table shows a shadow on that side, so a phone reader
 * sees that the columns continue.
 */
function useHorizontalOverflow() {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({
    start: false,
    end: false,
    scrolls: false,
  });
  const update = useCallback(() => {
    if (!box) return;
    const start = box.scrollLeft > 1;
    const end = box.scrollLeft + box.clientWidth < box.scrollWidth - 1;
    const scrolls = box.scrollWidth > box.clientWidth + 1;
    setEdges((current) =>
      current.start === start &&
      current.end === end &&
      current.scrolls === scrolls
        ? current
        : { start, end, scrolls },
    );
  }, [box]);
  useEffect(() => {
    if (!box) return;
    // The observer also reports the first size, at once.
    const observer = new ResizeObserver(update);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, [box, update]);
  return { ref: setBox, onScroll: update, ...edges };
}

interface Row {
  id: string;
  tier: "part" | "section";
  /** The part of a section row. */
  partId: string | null;
  label: string;
  values: Partial<Record<BudgetMetricKey, number>>;
}

/** Regular-budget amount of a node in one stage file; undefined if not printed. */
function regularBudget(node: BudgetNode, stage: BudgetMetricKey) {
  return (
    node.metricValues?.[stage]?.regular_budget ?? node.values?.regular_budget
  );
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
        partId: node.tier === "section" ? node.parentId : null,
        label: "",
        values: {},
      };
      // The stages come proposal first: the label of the latest edition
      // that has the row (a title can change between editions).
      row.label =
        node.tier === "part"
          ? `Part ${node.code}: ${node.label}`
          : `Section ${node.code}: ${node.label}`;
      row.values[stage] = regularBudget(node, stage);
      rows.set(node.id, row);
    }
  }
  const ordered: Row[] = [];
  // Unknown codes go last (a data check fails on them).
  for (const part of [...parts.values()].sort((a, b) =>
    comparePartCodes(a.code, b.code),
  )) {
    ordered.push(rows.get(part.id)!);
    const children = [...sections.values()]
      .filter((section) => section.parentId === part.id)
      .sort((a, b) => compareSectionCodes(a.code, b.code));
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
  const overflow = useHorizontalOverflow();
  /** Parts whose sections are shown; parts only by default. */
  const [openParts, setOpenParts] = useState<ReadonlySet<string>>(new Set());
  const togglePart = (id: string) =>
    setOpenParts((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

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
  // The row names stay in view while the amounts scroll; a shadow marks
  // the edge once they do.
  const stickyCell = `sticky start-0 z-10 min-w-[7rem] max-w-[8.5rem] sm:min-w-[9.5rem] sm:max-w-none ${overflow.start ? "shadow-[4px_0_6px_-4px_rgba(0,0,0,0.25)]" : ""}`;
  const partIds = table
    ? table.rows.filter((row) => row.tier === "part").map((row) => row.id)
    : [];
  const partsWithSections = new Set(
    table?.rows.flatMap((row) => (row.partId ? [row.partId] : [])),
  );
  const allOpen =
    partsWithSections.size > 0 &&
    [...partsWithSections].every((id) => openParts.has(id));

  return (
    <section aria-labelledby="programme-budget-sections" className="mt-10">
      <ChartHeading id="programme-budget-sections" className="mb-1">
        Regular budget {year} by section
      </ChartHeading>
      <p className="mb-3 text-sm text-gray-600">
        In the order of the budget document. Open a part to see its sections.
        Amounts are gross: they include Part XIV, Staff assessment. A dash means
        the document has no figure for that row.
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
        <div className="relative max-w-4xl">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() =>
                setOpenParts(allOpen ? new Set() : new Set(partIds))
              }
              className="text-sm text-un-blue underline-offset-2 hover:underline"
            >
              {allOpen ? "Hide all sections" : "Show all sections"}
            </button>
            {overflow.scrolls && (
              <p className="text-xs text-gray-500 sm:hidden">
                Scroll sideways for all columns.
              </p>
            )}
          </div>
          {/* Scrolls both ways, so that the column headings stay in view. */}
          <div
            ref={overflow.ref}
            onScroll={overflow.onScroll}
            className="max-h-[75vh] overflow-auto"
          >
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead className="sticky top-0 z-20 bg-white">
                <tr className="border-b border-gray-300 text-left text-gray-600">
                  <th
                    scope="col"
                    className={`${stickyCell} bg-white py-2 pe-2 font-medium`}
                  >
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
                        className="py-2 ps-2 text-right align-bottom font-medium"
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
                {table.rows
                  .filter((row) => !row.partId || openParts.has(row.partId))
                  .map((row) => (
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
                        className={`${stickyCell} py-1.5 pe-2 text-left ${row.tier === "section" ? "bg-white ps-5 font-normal sm:ps-7" : "bg-gray-50 ps-1 font-medium"}`}
                      >
                        {row.tier === "part" &&
                        partsWithSections.has(row.id) ? (
                          <button
                            type="button"
                            aria-expanded={openParts.has(row.id)}
                            onClick={() => togglePart(row.id)}
                            className="flex w-full items-start gap-1 text-left font-medium hover:text-un-blue"
                          >
                            <ChevronRight
                              aria-hidden="true"
                              className={`mt-0.5 size-4 shrink-0 transition-transform ${openParts.has(row.id) ? "rotate-90" : ""}`}
                            />
                            <span>{row.label}</span>
                          </button>
                        ) : (
                          <span
                            className={row.tier === "part" ? "block ps-5" : ""}
                          >
                            {row.label}
                          </span>
                        )}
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
                  <th
                    scope="row"
                    className={`${stickyCell} bg-white py-2 ps-1 pe-2 text-left`}
                  >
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
          {/* Fade at the edge with more columns. */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-l from-white to-transparent transition-opacity ${overflow.end ? "opacity-100" : "opacity-0"}`}
          />
        </div>
      )}
    </section>
  );
}
