"use client";

import { Chip } from "@un-eosg/ui/components/chip";
import { Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CHARTS, type ChartId } from "../../../content/charts";
import { DATASETS } from "../../../content/datasets";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { isRouteEnabled } from "@/lib/navigation";
import { FIGURE_TERMS, FIGURE_TERMS_FAQ, figureTerm } from "@/lib/figureTerms";
import { chartQuestions, noteShort } from "@/lib/notes/shorts";

export type { ChartId } from "../../../content/charts";

export interface ChartAboutProps {
  /** The chart's entry in `content/charts.ts`. */
  chart: ChartId;
  /** The year on the chip, e.g. 2024 or "2023/24". Omit when the chart shows no single year. */
  year?: number | string;
  /**
   * One state-dependent line, e.g. "ITC did not report for 2025." It is data,
   * not documentation, so it stays in the calling component.
   */
  children?: ReactNode;
  className?: string;
}

/**
 * The one "About this chart" control next to a chart (round-1 plan C1): a
 * chip "Expenditure · 2024 ⓘ".
 *
 * For the three Secretariat figures (Accounts, Expenditure, Budget report) a
 * short definition shows beside the chip, and the popover leads with that
 * definition and a small table of the three, with a link to the FAQ item on
 * why they differ (round-2 S3). Notes and related questions are folded away,
 * so the first view is a few lines, not a page.
 */
export function ChartAbout({
  chart,
  year,
  children,
  className,
}: ChartAboutProps) {
  const entry = CHARTS[chart];
  const dataset = DATASETS[entry.dataset];
  const term = figureTerm(entry.dataset);
  const showFaq = isRouteEnabled("/about/faq");
  const showMethod = isRouteEnabled("/about");
  const questions = chartQuestions(chart).filter(
    (question) => !(term && question.id === FIGURE_TERMS_FAQ),
  );
  const more = entry.notes.length + (showFaq ? questions.length : 0);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <Popover>
        <PopoverTrigger asChild>
          <Chip
            density="dense"
            className={className}
            aria-label={`About this chart: ${dataset.label}${year === undefined ? "" : ` ${year}`}`}
            data-chart-about={chart}
          >
            <span>
              {dataset.label}
              {year !== undefined && ` · ${year}`}
            </span>
            <Info className="size-3.5 self-center" aria-hidden="true" />
          </Chip>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-96 max-w-[calc(100vw-2rem)] space-y-3 text-sm leading-relaxed text-gray-700"
        >
          <p>
            <span className="font-medium text-gray-900">
              {term ? term.label : "About this chart"}:
            </span>{" "}
            {term ? `${term.definition}.` : entry.basis}
          </p>
          <p className="text-gray-600">Covers: {entry.covers}</p>
          {children && <p>{children}</p>}
          {term && (
            <table className="w-full border-collapse text-xs">
              <caption className="pb-1 text-start text-gray-500">
                The three Secretariat figures
              </caption>
              <tbody>
                {FIGURE_TERMS.map((row) => {
                  const current = row.dataset === term.dataset;
                  return (
                    <tr
                      key={row.dataset}
                      className={`border-t border-gray-200 align-top ${current ? "bg-gray-50" : ""}`}
                      aria-current={current ? "true" : undefined}
                    >
                      <th
                        scope="row"
                        className={`py-1 pe-2 text-start whitespace-nowrap ${current ? "font-semibold text-gray-900" : "font-medium text-gray-700"}`}
                      >
                        {row.label}
                        {current && (
                          <span className="block font-normal text-gray-500">
                            this chart
                          </span>
                        )}
                      </th>
                      <td className="py-1">
                        {row.counts}
                        <span className="block text-gray-500">
                          {row.source}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {term && showFaq && (
            <p>
              <Link
                href={`/about/faq/#faq-${FIGURE_TERMS_FAQ}`}
                className="text-un-blue-text underline underline-offset-2"
              >
                Why are there three figures?
              </Link>
            </p>
          )}
          {more > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-gray-500 select-none">
                More about this chart
              </summary>
              {entry.notes.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  {entry.notes.map((id) => (
                    <li key={id}>{noteShort(id)}</li>
                  ))}
                </ul>
              )}
              {showFaq && questions.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {questions.map((question) => (
                    <li key={question.id}>
                      <Link
                        href={`/about/faq/#faq-${question.id}`}
                        className="text-un-blue-text underline underline-offset-2"
                      >
                        {question.question}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          )}
          <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-200 pt-2">
            {showMethod && (
              <Link
                href={dataset.method}
                className="text-un-blue-text underline underline-offset-2"
              >
                Method
              </Link>
            )}
            <a
              href={dataset.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-un-blue-text underline underline-offset-2"
            >
              Source: {dataset.name}
            </a>
          </p>
        </PopoverContent>
      </Popover>
      {/* The popover leads with the same definition; on narrow screens the
          chip alone keeps the control row short. */}
      {term && (
        <span className="hidden text-xs text-gray-600 sm:inline">
          {term.definition}
        </span>
      )}
    </span>
  );
}
