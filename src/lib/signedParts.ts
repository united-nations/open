/**
 * Breakdown parts of a printed money total.
 *
 * Wherever amounts are printed (tooltip rows, totals), every part is listed
 * with its sign, so that the printed parts add up to the printed net total.
 * Tiles and bars draw only the positive parts (the @un-eosg/ui treemap
 * leaves out non-positive segments when it draws them).
 */

/** Every finite, non-zero part, negative parts included, in input order. */
export function signedParts<T extends { value: number }>(
  parts: readonly T[],
): T[] {
  return parts.filter(
    (part) => Number.isFinite(part.value) && part.value !== 0,
  );
}

/** Whether any part is negative (and so is printed but not drawn). */
export function hasNegativePart(
  parts: readonly { value: number }[] | undefined,
): boolean {
  return (parts ?? []).some((part) => part.value < 0);
}

/** One line for tooltips that list a negative part. */
export const NEGATIVE_PARTS_NOTE =
  "Negative amounts are included in the total but are not drawn.";
