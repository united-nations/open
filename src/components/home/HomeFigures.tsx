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

/** The expenditure of each box. The two money figures overlap (D13): never
 * add them. */
export function boxMoney(data: HomeData): {
  system: HomeMoney;
  secretariat: HomeMoney;
} {
  return {
    system: {
      shown: formatBudget(data.system.value),
      label: `expenditure in ${data.system.year}`,
      figure: data.system,
      href: `/system/organizations/?year=${data.system.year}`,
    },
    secretariat: {
      shown: formatBudget(data.secretariat.value),
      label: `expenditure in ${data.secretariat.year}`,
      figure: data.secretariat,
      href: `/secretariat/?year=${data.secretariat.year}`,
    },
  };
}

/** The figure of a box, right-aligned beside its title: a large light
 * number over its label. */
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
    <p className="flex flex-col items-end text-right">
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
