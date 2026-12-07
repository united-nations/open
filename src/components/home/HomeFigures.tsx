import Link from "next/link";
import type { ReactNode } from "react";
import { formatBudget } from "@/lib/entities";
import { isRouteEnabled } from "@/lib/navigation";
import { srcAttrs } from "@/lib/sources/attrs";
import type { HomeData, HomeFigure } from "./home-data";

export interface FigureSpec {
  key: string;
  figure: HomeFigure;
  shown: string;
  label: ReactNode;
  href: string;
}

/** The two headline figures (D13). They overlap: never add them. */
export function figureSpecs(data: HomeData): [FigureSpec, FigureSpec] {
  return [
    {
      key: "system",
      figure: data.system,
      shown: formatBudget(data.system.value),
      label: <>expenditure in {data.system.year}</>,
      href: `/system/organizations/?year=${data.system.year}`,
    },
    {
      key: "secretariat",
      figure: data.secretariat,
      shown: formatBudget(data.secretariat.value),
      label: (
        <>
          expenditure in {data.secretariat.year}, part of the UN System figure
        </>
      ),
      href: `/secretariat/?year=${data.secretariat.year}`,
    },
  ];
}

/** One figure: the number (a link to its page) and a one-line label. */
export function HeadlineFigure({ spec }: { spec: FigureSpec }) {
  const number = (
    <span
      {...srcAttrs("data", spec.figure.from, spec.figure.note)}
      className="text-4xl font-light tracking-tight text-gray-900 tabular-nums"
    >
      {spec.shown}
    </span>
  );
  return (
    <div className="flex flex-col gap-1">
      <dt className="order-2 text-sm leading-snug text-gray-600">
        {spec.label}
      </dt>
      <dd className="order-1">
        {isRouteEnabled(spec.href.split("?")[0]) ? (
          <Link
            href={spec.href}
            className="decoration-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue"
          >
            {number}
          </Link>
        ) : (
          number
        )}
      </dd>
    </div>
  );
}
