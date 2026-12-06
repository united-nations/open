import Link from "next/link";
import type { ReactNode } from "react";
import { ChartAbout, type ChartId } from "@/components/notes/ChartAbout";
import { formatBudget } from "@/lib/entities";
import { isRouteEnabled } from "@/lib/navigation";
import { srcAttrs } from "@/lib/sources/attrs";
import { cn } from "@/lib/utils";
import type { HomeData, HomeFigure } from "./home-data";

export interface FigureSpec {
  key: string;
  figure: HomeFigure;
  shown: string;
  label: ReactNode;
  href: string;
  chart: ChartId;
  chipYear: number;
}

/** The three headline figures (D13), each with one source chip. */
export function figureSpecs(data: HomeData): FigureSpec[] {
  return [
    {
      key: "system",
      figure: data.system,
      shown: formatBudget(data.system.value),
      label: (
        <>
          expenditure of {data.system.organizations} UN System organizations in{" "}
          {data.system.year}, the UN Secretariat with its peacekeeping
          operations counted as one
        </>
      ),
      href: `/system/organizations/?year=${data.system.year}`,
      chart: "entities-treemap",
      chipYear: data.system.year,
    },
    {
      key: "secretariat",
      figure: data.secretariat,
      shown: formatBudget(data.secretariat.value),
      label: (
        <>
          expenditure of the UN Secretariat in {data.secretariat.year}, from all
          funding sources
        </>
      ),
      href: `/secretariat/?year=${data.secretariat.year}`,
      chart: "secretariat-overview",
      chipYear: data.secretariat.year,
    },
    {
      key: "member-states",
      figure: data.memberStates,
      shown: String(data.memberStates.value),
      label: (
        <>
          Member States are assessed for the regular budget in{" "}
          {data.memberStates.year}
        </>
      ),
      href: "/secretariat/programme-budget/contributors/",
      chart: "rb-contributors",
      chipYear: data.memberStates.year,
    },
  ];
}

/** One figure: the number (a link to its page), its label and its source chip. */
export function HeadlineFigure({
  spec,
  numberClassName,
  labelClassName,
}: {
  spec: FigureSpec;
  numberClassName?: string;
  labelClassName?: string;
}) {
  const number = (
    <span
      {...srcAttrs("data", spec.figure.from, spec.figure.note)}
      className={cn("tabular-nums", numberClassName)}
    >
      {spec.shown}
    </span>
  );
  return (
    <div className="flex flex-col gap-1.5">
      <dt className={cn("order-2 text-sm leading-snug", labelClassName)}>
        {spec.label}
      </dt>
      <dd className="order-1">
        {isRouteEnabled(spec.href.split("?")[0]) ? (
          <Link
            href={spec.href}
            className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue"
          >
            {number}
          </Link>
        ) : (
          number
        )}
      </dd>
      <dd className="order-3">
        <ChartAbout chart={spec.chart} year={spec.chipYear} />
      </dd>
    </div>
  );
}

/** Says that the two totals overlap; never add them. */
export function TwoTotalsNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs leading-relaxed text-gray-600", className)}>
      The UN System figure includes the UN Secretariat, and the two come from
      different sources. Do not add them.
      {isRouteEnabled("/about/faq") && (
        <>
          {" "}
          <Link
            href="/about/faq/#faq-system-vs-secretariat"
            className="text-un-blue-text underline underline-offset-2"
          >
            Why the totals differ
          </Link>
        </>
      )}
    </p>
  );
}

/** Option A: a strip of the three headline figures under the hero. */
export function HeadlineStrip({ data }: { data: HomeData }) {
  return (
    <section aria-label="Headline figures" className="mt-8">
      <dl className="grid gap-6 border-y border-gray-200 py-6 sm:grid-cols-3 sm:gap-8">
        {figureSpecs(data).map((spec) => (
          <HeadlineFigure
            key={spec.key}
            spec={spec}
            numberClassName="text-3xl font-bold text-gray-900"
            labelClassName="text-gray-700"
          />
        ))}
      </dl>
      <TwoTotalsNote className="mt-3" />
    </section>
  );
}
