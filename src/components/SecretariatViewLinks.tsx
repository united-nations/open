"use client";

import { FinancialPanelSection } from "@un-eosg/ui/components/financial-panel-parts";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadStaticData, loadYearData } from "@/lib/data";
import { isRouteEnabled } from "@/lib/navigation";
import { PEACEKEEPING_SIDEBAR_HASH } from "@/lib/peacekeepingBudget";
import type { SecretariatPpbCrosswalk } from "@/lib/secretariatBudgetBreakdown";
import { linkWithYear } from "@/lib/yearParam";
import { STAFF_ASSESSMENT_CODE } from "@/lib/secretariatGroupings";
import type { BudgetData } from "@/types";
import manifest from "../../public/data/manifest.json";

/**
 * Links between the panels of one Secretariat entity on the overview, the
 * programme budget, the peacekeeping budget and the Extrabudgetary page.
 *
 * The pages use different sources, so the panels show no figures from the
 * other pages: only a link to them and to the question on why they differ.
 * Matches come from the programme-budget crosswalk and from identical codes,
 * never from names.
 */

const CROSSWALK_FILE = "secretariat-ppb-crosswalk.json";
const FAQ_HREF = "/about/faq/#faq-secretariat-three-totals";
const OVERVIEW_PATH = "/secretariat/";
const PPB_PATH = "/secretariat/programme-budget/";
const PKO_PATH = "/secretariat/peacekeeping-budget/";
const TRUST_FUNDS_PATH = "/secretariat/trust-funds/";
/** Reverse links from a shared budget unit list at most this many entities. */
const MAX_REVERSE = 3;

export type SecretariatViewFrom =
  | { page: "overview"; code: string }
  | { page: "programme-budget"; unitId: string }
  | { page: "peacekeeping-budget"; code: string }
  | { page: "trust-funds"; code: string };

interface ViewLink {
  href: string;
  label: string;
}

const search = () =>
  typeof window === "undefined" ? "" : window.location.search;

const link = (path: string, year: number, hash: string, label: string) => ({
  href: linkWithYear(path, search(), year, hash),
  label,
});

interface OverviewFile {
  entities: { code: string; name: string }[];
}

async function overviewEntities(year: number) {
  const file = await loadYearData<OverviewFile>("secretariat-overview", year);
  return new Map(file.entities.map((entity) => [entity.code, entity.name]));
}

/**
 * Whether the Peacekeeping budget page has this mission or account in the
 * cycle that ends in `year`. Its files use the start year of the cycle.
 */
async function onPeacekeepingPage(code: string, year: number) {
  const key = year - 1;
  const dataset = manifest.budgetPko.years.includes(key)
    ? "budget-pko-expenditure"
    : manifest.budgetPkoApproved.years.includes(key)
      ? "budget-pko-approved"
      : null;
  if (!dataset) return false;
  const file = await loadYearData<BudgetData>(dataset, key);
  return file.nodes.some((node) => node.code === code);
}

async function viewLinks(
  from: SecretariatViewFrom,
  year: number,
): Promise<ViewLink[]> {
  const crosswalk =
    await loadStaticData<SecretariatPpbCrosswalk>(CROSSWALK_FILE);
  const entries = crosswalk.years[String(year)]?.entities ?? {};

  if (from.page === "overview") {
    const links: ViewLink[] = [];
    const entry = entries[from.code];
    // The code (such as DPPA): the panel title already gives the name.
    // Staff assessment is a budget section, and its code is internal.
    const name =
      from.code === STAFF_ASSESSMENT_CODE ? "Staff assessment" : from.code;
    if (entry && entry.match !== "none")
      links.push(
        link(
          PPB_PATH,
          year,
          `#regular-budget=${encodeURIComponent(entry.unit)}`,
          entry.match === "shared"
            ? `Section ${entry.section} of the programme budget, which includes ${name}`
            : `${name} in the programme budget`,
        ),
      );
    if (
      entry?.match === "none" &&
      entry.reason === "peacekeeping" &&
      (await onPeacekeepingPage(from.code, year))
    )
      links.push(
        link(
          PKO_PATH,
          year,
          `#${PEACEKEEPING_SIDEBAR_HASH}=${encodeURIComponent(from.code)}`,
          `${name} in the peacekeeping budget`,
        ),
      );
    const trustFundId = `trust-fund-entity:${from.code}`;
    const trustFunds = manifest.budgetTrustFunds.years.includes(year)
      ? await loadYearData<BudgetData>("budget-trust-funds", year)
      : null;
    if (trustFunds?.nodes.some((node) => node.id === trustFundId))
      links.push(
        link(
          TRUST_FUNDS_PATH,
          year,
          `#trust-fund=${encodeURIComponent(trustFundId)}`,
          `${name} in the extrabudgetary resources`,
        ),
      );
    return links;
  }

  if (!manifest.secretariatOverview.years.includes(year)) return [];
  const names = await overviewEntities(year);
  const codes =
    from.page === "programme-budget"
      ? Object.entries(entries)
          .filter(
            ([, entry]) => entry.match !== "none" && entry.unit === from.unitId,
          )
          .map(([code]) => code)
      : [from.code];
  const known = codes.filter((code) => names.has(code));
  if (known.length === 0 || known.length > MAX_REVERSE) return [];
  return known.map((code) =>
    link(
      OVERVIEW_PATH,
      year,
      `#secretariat-entity=${encodeURIComponent(code)}`,
      `${code} in the Secretariat overview`,
    ),
  );
}

const PAGE_PATHS: Record<string, string> = {
  [OVERVIEW_PATH]: "/secretariat",
  [PPB_PATH]: "/secretariat/programme-budget",
  [PKO_PATH]: "/secretariat/peacekeeping-budget",
  [TRUST_FUNDS_PATH]: "/secretariat/trust-funds",
};

export function SecretariatViewLinks({
  from,
  year,
}: {
  from: SecretariatViewFrom;
  /** Calendar year (peacekeeping: the year in which the cycle ends). */
  year: number;
}) {
  const key = JSON.stringify([from, year]);
  const [loaded, setLoaded] = useState<{
    key: string;
    links: ViewLink[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    viewLinks(JSON.parse(key)[0] as SecretariatViewFrom, year)
      .then((links) => {
        if (!active) return;
        setLoaded({ key, links });
        setError(null);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(
          reason instanceof Error
            ? reason.message
            : "The links to other pages could not be loaded.",
        );
      });
    return () => {
      active = false;
    };
  }, [key, year]);

  if (error)
    return (
      <FinancialPanelSection heading="On other pages">
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      </FinancialPanelSection>
    );
  if (!loaded || loaded.key !== key) return null;
  const links = loaded.links.filter((item) =>
    isRouteEnabled(PAGE_PATHS[item.href.replace(/[?#].*$/, "")] ?? item.href),
  );
  if (links.length === 0) return null;
  const showFaq = isRouteEnabled("/about/faq");
  return (
    <FinancialPanelSection heading="On other pages">
      <ul className="space-y-1 text-sm">
        {links.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="text-un-blue-text underline underline-offset-2"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      {showFaq && (
        <p className="mt-2 text-xs text-gray-600">
          The pages use different sources.{" "}
          <Link href={FAQ_HREF} className="text-un-blue-text underline">
            Why the figures differ
          </Link>
        </p>
      )}
    </FinancialPanelSection>
  );
}
