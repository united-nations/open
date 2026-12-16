import { loadStaticData } from "@/lib/data";

/** One reviewed difference between the CEB data shown and a printed CEB report. */
export interface PrintedDifference {
  measure: string;
  printed: number;
  shown: number | null;
  report: string;
  table?: string;
  page?: number;
  class: string;
  note: string;
}

export interface PrintedDifferences {
  description: string;
  /** year → organization → notes (organization panels). */
  organizations: Record<string, Record<string, PrintedDifference[]>>;
  /** year → contributor → notes on contributor detail (contributor panels). */
  contributors: Record<
    string,
    Record<string, (PrintedDifference & { organization: string })[]>
  >;
}

let cache: Promise<PrintedDifferences> | null = null;

/** Reviewed printed-report differences (python/ceb_printed_controls.py). */
export function loadPrintedDifferences(): Promise<PrintedDifferences> {
  cache ??= loadStaticData<PrintedDifferences>("ceb-printed-differences.json");
  return cache;
}

/** Notes for an organization panel: revenue and expenditure differences. */
export function organizationPrintedNotes(
  data: PrintedDifferences | null,
  year: number,
  organization: string,
): PrintedDifference[] {
  return data?.organizations[String(year)]?.[organization] ?? [];
}

/**
 * Notes for a contributor panel: its own detail differences and, for a
 * calculated balance, the differences of the organizations it covers.
 */
export function contributorPrintedNotes(
  data: PrintedDifferences | null,
  year: number,
  contributor: string,
  balanceOrganizations: string[] = [],
): string[] {
  const own = (data?.contributors[String(year)]?.[contributor] ?? []).map(
    (item) => item.note,
  );
  const balances = balanceOrganizations.flatMap((organization) =>
    organizationPrintedNotes(data, year, organization)
      .filter((item) => item.measure !== "total_expenses")
      .map((item) => `${organization}: ${item.note}`),
  );
  return [...own, ...balances];
}

/** Download table: one row per reviewed printed-report difference. */
export const PRINTED_DIFFERENCE_TABLE_DESCRIPTION =
  "Figures where the CEB data shown differ from a printed CEB report, with both values and the reason. Differences under USD 2,000 are not listed.";

export function printedDifferenceRows(
  data: PrintedDifferences,
  years: number[],
): Record<string, string | number | null>[] {
  return years.flatMap((year) =>
    Object.entries(data.organizations[String(year)] ?? {}).flatMap(
      ([organization, items]) =>
        items.map((item) => ({
          year,
          organization,
          measure: item.measure,
          printed_usd: item.printed,
          shown_usd: item.shown,
          printed_source: item.report,
          note: item.note,
        })),
    ),
  );
}
