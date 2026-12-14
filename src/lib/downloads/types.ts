/**
 * Data downloads: one download for each data page, with the data that the
 * page shows, in Excel, CSV (ZIP) and JSON. See docs/plans/data-downloads.md.
 */
import type { Feature } from "@/lib/featureFlags";

/**
 * How a column is written. `usd` and `chf` are amounts, rounded to the cent;
 * `percent_points` is a percentage written as a number (22.0 means 22 %);
 * `rate` is an exchange rate (four decimals in Excel); `integer` is a count or
 * a page number.
 */
export type ColumnType =
  | "text"
  | "year"
  | "integer"
  | "number"
  | "usd"
  | "chf"
  | "percent_points"
  | "rate"
  | "date"
  | "boolean";

export interface Column {
  /** Header in every format: snake_case, with the unit where there is one. */
  key: string;
  type: ColumnType;
  /** One sentence for the column dictionary. */
  description: string;
}

/** Missing is null, never 0. */
export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export interface Table {
  /** snake_case; the sheet and CSV file name. Excel limits names to 31 characters. */
  name: string;
  /** One sentence: what one row is. */
  description: string;
  columns: readonly Column[];
  rows: readonly Row[];
}

/** Reads public/data. The build step gives one that reads from disk. */
export interface DataReader {
  json<T>(file: string): T;
}

export interface SourceDate {
  label: string;
  /** ISO date or date-time, as the data gives it. */
  value: string;
}

export interface PageTables {
  tables: Table[];
  /**
   * The years of the file, for the download dialog (for example
   * "2022/23–2026/27"). Default: the range of the `year` columns.
   */
  coverage?: string;
  /** Retrieval or "as of" dates of the inputs, for the README. */
  sourceDates: SourceDate[];
}

export interface DownloadBuilder {
  route: string;
  /** Feature flags that change what the page shows (beyond its route). */
  flags?: readonly Feature[];
  /** Page-specific notes for the README: scope, overlaps, rules for use. */
  notes: readonly string[];
  build(reader: DataReader): PageTables;
}

/** `row_type` values. The data's own `record_kind` words, plus two more. */
export const ROW_TYPES = {
  reported_named: "A figure that the source reports for a named item.",
  reported_aggregate:
    "A total that the source reports for a group as a whole, without breaking it down (for example several contributors together).",
  calculated_balance:
    "A remainder that Open UN calculates: a total that the source reports, minus the parts that the source lists. With this row, the parts add up to the total.",
  derived_total:
    "A total that Open UN gets by adding up reported figures. The source does not print it as a single figure.",
  memo: "For information only. The row is not part of the total, so don’t add it to the other rows (for example voluntary contributions in kind).",
} as const;

export type RowType = keyof typeof ROW_TYPES;

export const ROW_TYPE_COLUMN: Column = {
  key: "row_type",
  type: "text",
  description: "What kind of figure the row is; see “Row types”.",
};

/** Rounds an amount to the cent; keeps null. */
export function cents(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value)) throw new Error(`Not a finite amount: ${value}`);
  return Math.round(value * 100) / 100;
}
