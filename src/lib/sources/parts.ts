/**
 * Parts registry for the Sources overlay. An aggregate (a total, a big number)
 * lists the parts it sums, each with value, label and source citation. The DOM
 * holds only data-src-parts=<id>; the parts stay in this client registry and
 * are built only when the overlay reads them (with ?sources=1).
 *
 * Server-safe: on the server, registerParts() does nothing. Register from the
 * client component that renders the number.
 */
import { srcAttrs, type SrcAttrs } from "@/lib/sources/attrs";

export type PartsUnit = "USD" | "CHF" | "people" | "count";

export interface SourcePart {
  label: string;
  /** Signed value in the unit of the aggregate. */
  value: number;
  /** Citation: document symbol, page, table, row, column; or dataset file and field. */
  from: string;
  url?: string;
  note?: string;
}

/** Evidence without an amount (a table or section that supports the figure). */
export interface SourceReference {
  label: string;
  from: string;
  url?: string;
}

export interface Aggregate {
  /** What the total is, for example "Expenditure 2024, all organizations". */
  label: string;
  total: number;
  unit: PartsUnit;
  parts: SourcePart[];
  /** Where the total comes from, if it is stated as such in a source. */
  from?: string;
  note?: string;
  references?: SourceReference[];
  /** Allowed absolute difference between the sum of parts and the total. */
  tolerance?: number;
}

/**
 * Families of marked aggregates. Each family has a data test
 * (src/lib/tests/sourceParts.test.mjs) that its parts sum to its total.
 */
export const PARTS_FAMILIES = [
  "budget-node",
  "budget-calculation",
  "contributor-rows",
  "ceb-entities",
  "ceb-contributors",
  "ceb-countries",
  "ceb-sdgs",
  "ceb-functions",
  "ceb-personnel",
  "pooled-funds",
  "secretariat-records",
  "series",
] as const;
export type PartsFamily = (typeof PARTS_FAMILIES)[number];

/** Stable id for data-src-parts. Same on server and client (no hydration diff). */
export function partsId(
  family: PartsFamily,
  ...keys: readonly (string | number | boolean | null | undefined)[]
): string {
  return [family, ...keys.map((key) => String(key ?? "-"))].join(":");
}

/** Short stable key (FNV-1a) for ids built from long content. */
export function hashKey(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export const DEFAULT_TOLERANCE = 0.005;

/** For exports whose values and total are each rounded to cents. */
export function centsTolerance(parts: number): number {
  return DEFAULT_TOLERANCE * (parts + 1) + 1e-6;
}
const MAX_ENTRIES = 5000;
const registry = new Map<string, () => Aggregate>();

/** Stores a builder; it runs only when the overlay reads the id. */
export function registerParts(id: string, build: () => Aggregate): void {
  if (typeof window === "undefined") return;
  registry.delete(id);
  registry.set(id, build);
  if (registry.size > MAX_ENTRIES) {
    registry.delete(registry.keys().next().value!);
  }
}

export function readParts(id: string): Aggregate | undefined {
  return registry.get(id)?.();
}

export function checkParts(aggregate: Aggregate) {
  const sum = aggregate.parts.reduce((total, part) => total + part.value, 0);
  const difference = sum - aggregate.total;
  const tolerance = aggregate.tolerance ?? DEFAULT_TOLERANCE;
  return {
    sum,
    difference,
    ok:
      Math.abs(difference) <= tolerance &&
      (aggregate.parts.length > 0 || aggregate.total === 0),
  };
}

/** Throws when the parts do not sum to the total. */
export function assertParts(id: string, aggregate: Aggregate): void {
  const { sum, difference, ok } = checkParts(aggregate);
  if (!ok) {
    throw new Error(
      `Parts of ${id} (${aggregate.label}) sum to ${sum}, total is ${aggregate.total} (difference ${difference}, ${aggregate.parts.length} parts)`,
    );
  }
}

/**
 * Registers the parts and returns the attributes for the element that shows
 * the total. `from` is the one-line source of the total.
 */
export function partsAttrs(
  id: string,
  from: string,
  build: () => Aggregate,
): SrcAttrs {
  registerParts(id, build);
  return { ...srcAttrs("data", from), "data-src-parts": id };
}
