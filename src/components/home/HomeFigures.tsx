import Link from "next/link";
import { formatBudget } from "@/lib/entities";
import { isRouteEnabled } from "@/lib/navigation";
import { srcAttrs } from "@/lib/sources/attrs";
import type { HomeData, HomeFigure } from "./home-data";

export interface HomeFact {
  key: string;
  shown: string;
  label: string;
  /** The money figure links to its page and carries its source. */
  figure?: HomeFigure;
  href?: string;
}

/** The facts of each box: money and size, in the same style. The two money
 * figures overlap (D13): never add them. */
export function boxFacts(data: HomeData): {
  system: HomeFact[];
  secretariat: HomeFact[];
} {
  return {
    system: [
      {
        key: "money",
        shown: formatBudget(data.system.value),
        label: `expenditure in ${data.system.year}`,
        figure: data.system,
        href: `/system/organizations/?year=${data.system.year}`,
      },
      {
        key: "count",
        shown: String(data.system.organizations),
        label: "organizations",
      },
    ],
    secretariat: [
      {
        key: "money",
        shown: formatBudget(data.secretariat.value),
        label: `expenditure in ${data.secretariat.year}`,
        figure: data.secretariat,
        href: `/secretariat/?year=${data.secretariat.year}`,
      },
      {
        key: "count",
        shown: String(data.secretariat.entities),
        label: "entities",
      },
    ],
  };
}

/** A row of equal facts: a light number over a small label, divided by a rule. */
export function HomeFacts({ facts }: { facts: readonly HomeFact[] }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-3">
      {facts.map((fact, index) => {
        const number = (
          <span
            {...(fact.figure
              ? srcAttrs("data", fact.figure.from, fact.figure.note)
              : {})}
            className="text-3xl font-light tracking-tight text-gray-900 tabular-nums"
          >
            {fact.shown}
          </span>
        );
        return (
          <div
            key={fact.key}
            className={
              index > 0
                ? "flex flex-col gap-0.5 border-l border-gray-300 pl-6"
                : "flex flex-col gap-0.5"
            }
          >
            <dt className="order-2 text-sm text-gray-600">{fact.label}</dt>
            <dd className="order-1">
              {fact.href && isRouteEnabled(fact.href.split("?")[0]) ? (
                <Link
                  href={fact.href}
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
      })}
    </dl>
  );
}
