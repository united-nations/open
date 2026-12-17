import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  formatBudget,
  getTotalContributions,
  type ContributorData,
} from "@/lib/contributors";
import { isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled, SYSTEM_CONTRIBUTORS_PATH } from "@/lib/navigation";

async function readData<T>(filename: string): Promise<T> {
  return JSON.parse(
    await readFile(path.join(process.cwd(), "public/data", filename), "utf8"),
  ) as T;
}

/** Both totals with one decimal ("$63.0B"), so they read at the same precision. */
function formatTotal(value: number): string {
  return value >= 1e9 ? `$${(value / 1e9).toFixed(1)}B` : formatBudget(value);
}

interface Figure {
  value: string;
  label: string;
  /** Visible on phones, where the three figures share one row. */
  shortLabel: string;
  href: string;
}

/**
 * Three headline figures of the UN System for the year that the data pages
 * open on (the manifest default), read from the same exports at build time:
 * total expenditure and number of organizations (Organizations page), total
 * revenue (Contributors page). CEB totals are gross: the line below says so.
 */
export async function HomeKeyFigures() {
  const manifest =
    await readData<Record<string, { default: number }>>("manifest.json");
  const expenditureYear = manifest.entitySpending.default;
  const revenueYear = manifest.donors.default;
  const [spending, donors] = await Promise.all([
    readData<{ entity: string; amount: number }[]>(
      `entity-spending-${expenditureYear}.json`,
    ),
    readData<Record<string, ContributorData>>(`donors-${revenueYear}.json`),
  ]);
  if (!spending.length) throw new Error("HomeKeyFigures: no expenditure");
  const expenditure = spending.reduce((sum, row) => sum + row.amount, 0);
  const organizations = new Set(spending.map((row) => row.entity)).size;
  const revenue = Object.values(donors).reduce(
    (sum, donor) => sum + getTotalContributions(donor.contributions),
    0,
  );
  const whyGross =
    isRouteEnabled("/about/faq") && isNoteEnabled("total-un-cost");
  const figures: Figure[] = [
    {
      value: formatTotal(expenditure),
      label: `Total expenditure of UN System organizations in ${expenditureYear}`,
      shortLabel: `UN System expenditure, ${expenditureYear}`,
      href: "/system/organizations",
    },
    {
      value: formatTotal(revenue),
      label: `Total revenue of UN System organizations in ${revenueYear}`,
      shortLabel: `UN System revenue, ${revenueYear}`,
      href: SYSTEM_CONTRIBUTORS_PATH,
    },
    {
      value: String(organizations),
      label: `UN System organizations that reported expenditure for ${expenditureYear}`,
      shortLabel: `Organizations reporting, ${expenditureYear}`,
      href: "/system/organizations",
    },
  ];
  return (
    <section aria-labelledby="key-figures" className="mt-6 sm:mt-8">
      <h2 id="key-figures" className="sr-only">
        Key figures
      </h2>
      {/* Phones: one compact row, so that the two section boxes below stay
          on the first screen. */}
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {figures.map((figure) => (
          <li key={figure.label}>
            <Link
              href={figure.href}
              className="group block h-full rounded-xl px-2.5 py-2 ring-1 ring-gray-200 transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-un-blue focus-visible:outline-none sm:px-4 sm:py-3"
            >
              <span className="block text-lg font-semibold text-gray-900 tabular-nums sm:text-2xl">
                {figure.value}
              </span>
              <span className="mt-0.5 block text-xs leading-4 [overflow-wrap:anywhere] hyphens-auto text-gray-600 group-hover:text-un-blue-text sm:hidden">
                {figure.shortLabel}
              </span>
              <span className="mt-1 hidden text-sm leading-5 text-gray-600 group-hover:text-un-blue-text sm:block">
                {figure.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-5 text-gray-500 sm:text-sm">
        Source: CEB Financial Statistics. These totals are gross: money that one
        UN organization transfers to another can be counted twice.
        {whyGross && (
          <>
            {" "}
            <Link
              href="/about/faq/#faq-total-un-cost"
              className="underline underline-offset-2 hover:text-un-blue-text"
            >
              More on the total
            </Link>
          </>
        )}
      </p>
    </section>
  );
}
