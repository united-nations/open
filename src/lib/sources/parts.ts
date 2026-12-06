/**
 * Parts registry for the Sources overlay. An aggregate (a total, a big number)
 * lists the parts it sums, each with value, label and source citation. The DOM
 * holds only data-src-parts=<id>; the parts stay in this client registry and
 * are built only when the overlay reads them (with ?sources=1).
 *
 * Server-safe: on the server, registerParts() does nothing. Register from the
 * client component that renders the number.
 */
import {
  sourcesOn,
  srcAttrs,
  type SrcAttrs,
  type SrcKind,
} from "@/lib/sources/attrs";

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

/** A total stated by a source independently of the parts, to check them against. */
export interface StatedTotal {
  value: number;
  /** Where it is stated: export field, document row, published total. */
  from: string;
}

export interface Aggregate {
  /** What the total is, for example "Expenditure 2024, all organizations". */
  label: string;
  /** The value the page shows. */
  total: number;
  unit: PartsUnit;
  parts: SourcePart[];
  /** Where the total comes from (one line). */
  from?: string;
  note?: string;
  references?: SourceReference[];
  /**
   * The independent total the parts must sum to. Without it, the shown total
   * is derived from the parts by code and the overlay says so (no check).
   */
  stated?: StatedTotal;
  /** Allowed absolute difference between the sum of parts and the stated total. */
  tolerance?: number;
}

/**
 * Families of marked aggregates. Each family with stated totals has a data
 * test (src/lib/tests/sourceParts.test.mjs) against those totals.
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

export const DEFAULT_TOLERANCE = 0.005;

/** For exports whose values and total are each rounded to cents. */
export function centsTolerance(parts: number): number {
  return DEFAULT_TOLERANCE * (parts + 1) + 1e-6;
}

/**
 * True only in the browser with ?sources=1. Everything that costs work
 * (registration, citation strings, source lists) waits for it.
 */
export function sourcesEnabled(): boolean {
  return (
    typeof window !== "undefined" && sourcesOn(window.location.search)
  );
}

const MAX_ENTRIES = 5000;
const registry = new Map<string, () => Aggregate>();
const listeners = new Set<() => void>();
let version = 0;
let notifying = false;

/** Overlay subscription: called (batched) after builders change. */
export function subscribeParts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function partsVersion(): number {
  return version;
}

/**
 * Stores a builder; it runs only when the overlay reads the id. A no-op
 * unless sourcesEnabled(): visitors pay nothing.
 */
export function registerParts(id: string, build: () => Aggregate): void {
  if (!sourcesEnabled()) return;
  registry.delete(id);
  registry.set(id, build);
  if (registry.size > MAX_ENTRIES) {
    registry.delete(registry.keys().next().value!);
  }
  version++;
  if (notifying) return;
  notifying = true;
  queueMicrotask(() => {
    notifying = false;
    listeners.forEach((listener) => listener());
  });
}

export function hasParts(id: string): boolean {
  return registry.has(id);
}

export function readParts(id: string): Aggregate | undefined {
  return registry.get(id)?.();
}

export type PartsCheck =
  | { status: "derived"; sum: number }
  | { status: "ok" | "mismatch"; sum: number; difference: number };

/**
 * Compares the sum of the parts with the stated total. Without a stated
 * total the check cannot fail, so it reports "derived" instead of a pass.
 */
export function checkParts(aggregate: Aggregate): PartsCheck {
  const sum = aggregate.parts.reduce((total, part) => total + part.value, 0);
  if (!aggregate.stated) return { status: "derived", sum };
  const difference = sum - aggregate.stated.value;
  const tolerance = aggregate.tolerance ?? DEFAULT_TOLERANCE;
  const ok =
    Math.abs(difference) <= tolerance &&
    (aggregate.parts.length > 0 || aggregate.stated.value === 0);
  return { status: ok ? "ok" : "mismatch", sum, difference };
}

/** Throws when the parts do not sum to the stated total, or none is stated. */
export function assertParts(id: string, aggregate: Aggregate): void {
  const check = checkParts(aggregate);
  if (check.status !== "ok") {
    throw new Error(
      check.status === "derived"
        ? `Parts of ${id} (${aggregate.label}) have no stated total to check`
        : `Parts of ${id} (${aggregate.label}) sum to ${check.sum}, stated total is ${aggregate.stated!.value} (difference ${check.difference}, ${aggregate.parts.length} parts)`,
    );
  }
}

/**
 * Registers the parts and returns the attributes for the element that shows
 * the total. Cheap and the same in every case (no hydration difference);
 * the builder and its citation strings run only in the overlay.
 */
export function partsAttrs(id: string, build: () => Aggregate): SrcAttrs {
  registerParts(id, build);
  return { "data-src-kind": "data", "data-src-parts": id };
}

/**
 * srcAttrs whose citation string is built only with ?sources=1. Use it only
 * for elements that are not in the server HTML (tooltips, opened panels),
 * or the attributes would differ at hydration.
 */
export function lazySrcAttrs(
  kind: SrcKind,
  from: () => string,
  note?: () => string | undefined,
): SrcAttrs | Record<string, never> {
  return sourcesEnabled() ? srcAttrs(kind, from(), note?.()) : {};
}
