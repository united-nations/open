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
  reported_named: "A named figure as the source reports it.",
  reported_aggregate:
    "A group of figures that the source reports as one figure, without the names of its parts.",
  calculated_balance:
    "Open UN calculates this figure so that the parts equal a total that the source reports. It is the difference between that total and the reported parts.",
  derived_total:
    "Open UN adds reported figures to make this total. It is not printed in the source as one figure.",
  memo: "A figure for reference that is not added with the other rows (for example a published total that differs from the sum of its parts).",
} as const;

export type RowType = keyof typeof ROW_TYPES;

export const ROW_TYPE_COLUMN: Column = {
  key: "row_type",
  type: "text",
  description: "What kind of figure this row is. See “Row types” in this file.",
};

/** Rounds an amount to the cent; keeps null. */
export function cents(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value)) throw new Error(`Not a finite amount: ${value}`);
  return Math.round(value * 100) / 100;
}
