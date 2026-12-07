import Link from "next/link";
import { formatBudget } from "@/lib/entities";
import { isRouteEnabled } from "@/lib/navigation";
import { srcAttrs } from "@/lib/sources/attrs";
import type { HomeData, HomeFigure } from "./home-data";

export interface HomeMoney {
  shown: string;
  label: string;
  /** The money figure links to its page and carries its source. */
  figure: HomeFigure;
  href: string;
}

export interface BoxFacts {
  money: HomeMoney;
  /** The size of the box, written into its description. */
  count: string;
}

/** The facts of each box: its expenditure and its size. The two money
 * figures overlap (D13): never add them. */
export function boxFacts(data: HomeData): {
  system: BoxFacts;
  secretariat: BoxFacts;
} {
  return {
    system: {
      money: {
        shown: formatBudget(data.system.value),
        label: `expenditure in ${data.system.year}`,
        figure: data.system,
        href: `/system/organizations/?year=${data.system.year}`,
      },
      count: `${data.system.organizations} organizations`,
    },
    secretariat: {
      money: {
        shown: formatBudget(data.secretariat.value),
        label: `expenditure in ${data.secretariat.year}`,
        figure: data.secretariat,
        href: `/secretariat/?year=${data.secretariat.year}`,
      },
      count: `${data.secretariat.entities} entities`,
    },
  };
}

/** The headline figure of a box: a large light number with its label. */
export function HomeMoneyFigure({ money }: { money: HomeMoney }) {
  const number = (
    <span
      {...srcAttrs("data", money.figure.from, money.figure.note)}
      className="text-3xl font-light tracking-tight text-gray-900 tabular-nums"
    >
      {money.shown}
    </span>
  );
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      {isRouteEnabled(money.href.split("?")[0]) ? (
        <Link
          href={money.href}
          className="decoration-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue"
        >
          {number}
        </Link>
      ) : (
        number
      )}
      <span className="text-sm text-gray-600">{money.label}</span>
    </p>
  );
}
