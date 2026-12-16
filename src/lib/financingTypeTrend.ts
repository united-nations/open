/** The four CEB financing types that the organization revenue trend draws. */
export const CEB_FINANCING_TYPES = [
  "Assessed",
  "Voluntary un-earmarked",
  "Voluntary earmarked",
  "Other",
] as const;

export type FinancingTypePoint = { year: string } & Record<
  (typeof CEB_FINANCING_TYPES)[number],
  number | null
>;

/**
 * One trend point from an entity-revenue `by_type` record. A type that the
 * source does not report for the year stays null (a gap), never 0.
 */
export function financingTypePoint(
  year: number | string,
  byType: Readonly<Record<string, number | null | undefined>>,
): FinancingTypePoint {
  const point = { year: String(year) } as FinancingTypePoint;
  for (const type of CEB_FINANCING_TYPES) {
    const value = byType[type];
    if (value !== undefined && value !== null && !Number.isFinite(value))
      throw new Error(`Financing type ${type} in ${year} is not a number`);
    point[type] = value ?? null;
  }
  return point;
}
