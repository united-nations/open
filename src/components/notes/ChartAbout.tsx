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
 * chip "Accounts · 2024 ⓘ" that opens the basis, the coverage, up to three
 * notes, related questions, and the method and source links.
 */
export function ChartAbout({
  chart,
  year,
  children,
  className,
}: ChartAboutProps) {
  const entry = CHARTS[chart];
  const dataset = DATASETS[entry.dataset];
  const questions = chartQuestions(chart);
  const showFaq = isRouteEnabled("/about/faq");
  const showMethod = isRouteEnabled("/about");
  return (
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
        className="w-80 max-w-[calc(100vw-2rem)] space-y-3 text-sm leading-relaxed text-gray-700"
      >
        <p className="font-medium text-gray-900">About this chart</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-gray-500">Basis</dt>
          <dd>{entry.basis}</dd>
          <dt className="text-gray-500">Covers</dt>
          <dd>{entry.covers}</dd>
        </dl>
        {(entry.notes.length > 0 || children) && (
          <ul className="list-disc space-y-1 pl-4">
            {children && <li>{children}</li>}
            {entry.notes.map((id) => (
              <li key={id}>{noteShort(id)}</li>
            ))}
          </ul>
        )}
        {showFaq && questions.length > 0 && (
          <div>
            <p className="text-gray-500">Related questions</p>
            <ul className="mt-1 space-y-1">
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
          </div>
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
  );
}
