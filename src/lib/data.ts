import type { BudgetData } from "@/types";
import { withPrintedLabels } from "@/lib/budgetLabels";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

// Share concurrent requests while leaving long-lived data caching to callers.
const pending = new Map<string, Promise<unknown>>();

async function loadData<T>(filename: string, error: string): Promise<T> {
  const existing = pending.get(filename);
  if (existing) return existing as Promise<T>;
  const request = fetch(`${basePath}/data/${filename}`)
    .then((response) => {
      if (!response.ok) throw new Error(error);
      return response.json() as Promise<T>;
    })
    .finally(() => pending.delete(filename));
  pending.set(filename, request);
  return request;
}

export function loadYearData<T>(dataset: string, year: number): Promise<T> {
  const request = loadData<T>(
    `${dataset}-${year}.json`,
    `Failed to load ${dataset} data for year ${year}`,
  );
  return dataset.startsWith("budget-ppb-")
    ? request.then((data) => withPrintedLabels(data as BudgetData) as T)
    : request;
}

export function loadStaticData<T>(filename: string): Promise<T> {
  return loadData(filename, `Failed to load ${filename}`);
}

// UNINFO Cooperation Framework types
export type UninfoMetricKey = "required" | "available" | "spent";

export interface UninfoMetrics {
  required: number;
  available: number;
  spent: number;
  /** Metrics the source did not report; their 0 means unknown, not zero. */
  notReported?: UninfoMetricKey[];
}

/** Country totals: summed SDG rows; some rows can lack a metric. */
export interface UninfoTotals extends UninfoMetrics {
  /** Per metric, how many summed rows did not report it (partial totals). */
  notReportedRows?: Partial<Record<UninfoMetricKey, number>>;
  /** Number of summed rows, given when a total is partial. */
  rows?: number;
}

export interface UninfoProject {
  id: number;
  row_key: string;
  agency: string;
  sdg: number | null;
  code: string;
  name: string;
  description: string | null;
  start: string | null;
  end: string | null;
  outcome: string | null;
  required: number;
  available: number;
  spent: number;
  notReported?: UninfoMetricKey[];
}

export interface UninfoScope {
  year: number;
  period_status: "year_filtered";
  /** ISO date-time of the UNINFO API query. */
  retrievedAt: string;
  geographic_scope: "workspace" | "country";
  workspace_countries: string[];
  projects_year: number;
  framework_year: number;
}

// Full country data (loaded per-country)
export interface UninfoCountryFull extends UninfoScope {
  workspace_id: number;
  /** UN name used across the site. */
  name: string;
  /** UNINFO spelling of the workspace or country. */
  sourceName: string;
  totals: UninfoTotals;
  sdgs: Record<string, UninfoMetrics>;
  projects: UninfoProject[];
  framework?: FrameworkNode[];
}

// Index entry (for quick lookups)
export interface UninfoCountryIndex extends UninfoScope {
  workspace_id: number;
  /** UN name used across the site. */
  name: string;
  /** UNINFO spelling of the workspace or country. */
  sourceName: string;
  totals: UninfoTotals;
  project_count: number;
}

export interface UninfoSdgData {
  year: number;
  /** ISO date-time of the UNINFO API query. */
  retrievedAt: string;
  name: string;
  totals: UninfoMetrics;
  countries: Record<string, UninfoMetrics>;
  top_underfunded: string[];
}

// Results Framework types (SP -> OC -> OU hierarchy)
export interface FrameworkNode extends UninfoMetrics {
  id: number;
  code: string;
  name: string;
  description?: string;
  children?: FrameworkNode[];
}

// Caches
let uninfoCountryIndexCache: Record<string, UninfoCountryIndex> | null = null;
const uninfoCountryCache: Record<string, UninfoCountryFull> = {};
let uninfoSdgsCache: Record<string, UninfoSdgData> | null = null;

export async function loadUninfoCountryIndex(): Promise<
  Record<string, UninfoCountryIndex>
> {
  if (uninfoCountryIndexCache) return uninfoCountryIndexCache;
  uninfoCountryIndexCache = await loadStaticData<
    Record<string, UninfoCountryIndex>
  >("uninfo-countries-index.json");
  return uninfoCountryIndexCache;
}

export async function loadUninfoCountry(
  iso3: string,
): Promise<UninfoCountryFull | null> {
  if (uninfoCountryCache[iso3]) return uninfoCountryCache[iso3];
  try {
    const data = await loadStaticData<UninfoCountryFull>(
      `uninfo-countries/${iso3}.json`,
    );
    uninfoCountryCache[iso3] = data;
    return data;
  } catch {
    return null;
  }
}

export async function loadUninfoSdgs(): Promise<Record<string, UninfoSdgData>> {
  if (uninfoSdgsCache) return uninfoSdgsCache;
  uninfoSdgsCache =
    await loadStaticData<Record<string, UninfoSdgData>>("uninfo-sdgs.json");
  return uninfoSdgsCache;
}
