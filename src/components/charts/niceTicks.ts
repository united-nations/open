/**
 * Round axis values from 0 up to at least `max`: about `count` equal steps of
 * 1, 2, 2.5 or 5 × 10ⁿ. The last value is the top of the axis, so charts that
 * share a maximum also share their ticks.
 */
export function niceTicks(max: number, count = 4): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw * 0.999) ??
    10 * power;
  const steps = Math.ceil(max / step - 1e-9);
  return Array.from({ length: steps + 1 }, (_, index) => index * step);
}

/**
 * Round ticks for a signed axis that keeps its exact lower edge `min` (≤ 0):
 * a tiny negative balance must not get a full negative tick. Returns the
 * ticks inside [min, top] and the rounded top.
 */
export function signedNiceTicks(
  min: number,
  max: number,
  count = 4,
): { ticks: number[]; top: number } {
  const span = Math.max(max, 0) - Math.min(min, 0);
  const step = (niceTicks(span, count)[1] ?? 1) || 1;
  const top = Math.max(step, Math.ceil(max / step - 1e-9) * step);
  const ticks: number[] = [];
  for (
    let value = Math.ceil(min / step - 1e-9) * step;
    value <= top + step / 2;
    value += step
  ) {
    ticks.push(Math.round(value / step) * step + 0); // + 0 turns -0 into 0
  }
  return { ticks, top };
}

/**
 * At most `max` evenly spaced years, counted back from the latest year, for a
 * year x-axis. Use with `interval="preserveEnd"`, which moves the last label
 * inside the plot; the spacing leaves room so no label is dropped.
 */
export function yearTicks(
  values: readonly (string | number | null | undefined)[],
  max = 6,
): (string | number)[] {
  const years = values.filter(
    (year): year is string | number => year !== null && year !== undefined,
  );
  if (years.length <= max) return years;
  const stride = Math.ceil((years.length - 1) / (max - 1));
  return years.filter((_, index) => (years.length - 1 - index) % stride === 0);
}

/** Round y-axis domain and ticks (from 0, or the exact negative minimum) for line charts of the given series. */
export function niceLineAxis(
  rows: readonly object[],
  keys: readonly string[],
): { domain: [number, number]; ticks: number[] } {
  let max = 0;
  let min = 0;
  for (const row of rows) {
    for (const key of keys) {
      const value = (row as Record<string, unknown>)[key];
      if (typeof value === "number" && Number.isFinite(value)) {
        max = Math.max(max, value);
        min = Math.min(min, value);
      }
    }
  }
  if (min < 0) {
    const signed = signedNiceTicks(min, max);
    return { domain: [min, signed.top], ticks: signed.ticks };
  }
  const ticks = niceTicks(max);
  return { domain: [0, ticks.at(-1) ?? 1], ticks };
}
