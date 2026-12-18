import { fiscalYearFromEnd } from "@/lib/fiscalYears";

export interface BasisRecord {
  year?: number;
  funding_source: string;
  financial_year?: string;
}

/**
 * The July–June period of a peacekeeping entity in an overview year: the
 * cycle that ends in that year. A record that prints a July–June label must
 * agree with it.
 */
export function peacekeepingPeriod(
  year: number,
  records: readonly BasisRecord[],
): string {
  const cycle = fiscalYearFromEnd(year);
  for (const record of records) {
    const printed = record.financial_year;
    if (printed && /^\d{4}\/\d{2}$/.test(printed) && printed !== cycle.label)
      throw new Error(`Peacekeeping period ${printed} in overview ${year}`);
  }
  return `${cycle.label} (July ${cycle.start} to June ${cycle.end})`;
}

const JULY_JUNE = /^\d{4}\/\d{2}$/;

/** True for a record that prints a July–June peacekeeping period. */
export function isJulyJuneRecord(record: BasisRecord): boolean {
  return JULY_JUNE.test(record.financial_year ?? "");
}

/**
 * The period sentence for one map location, from the financial years of its
 * records: July–June peacekeeping budget amounts, calendar-year amounts, or
 * both. Null when there are no records.
 */
export function locationPeriodSentence(
  year: number,
  records: readonly BasisRecord[],
): string | null {
  const julyJune = records.filter(isJulyJuneRecord);
  const calendar = records.filter((record) => !isJulyJuneRecord(record));
  for (const record of calendar)
    if (record.financial_year && record.financial_year !== String(year))
      throw new Error(
        `Financial year ${record.financial_year} in overview ${year}`,
      );
  if (julyJune.length === 0)
    return calendar.length > 0 ? `Amounts cover calendar year ${year}.` : null;
  const period = peacekeepingPeriod(year, julyJune);
  if (calendar.length === 0) return `Amounts cover ${period}.`;
  return `Peacekeeping budget amounts cover ${period}; other amounts cover calendar year ${year}.`;
}
