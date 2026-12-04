const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** "2,466", "45%", "1.2M" (compact only from one million on). */
export function formatValue(value: number, percent = false) {
  if (percent) return `${formatter.format(value)}%`;
  return Math.abs(value) >= 1_000_000
    ? compact.format(value)
    : formatter.format(value);
}

/** "2,466 pillars" style counts with a plural. */
export function countLabel(count: number, one: string, many = `${one}s`) {
  return `${formatter.format(count)} ${count === 1 ? one : many}`;
}

/** A public asset URL with the GitHub Pages base path. */
export function withBasePath(src: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${src}`;
}

const scaleWords: Record<string, string> = {
  K: "thousand",
  M: "million",
  B: "billion",
  T: "trillion",
};

/** "$64.4B" as a big figure: the number and the scale as a word
 * ({ value: "$64.4", unit: "billion" }). Takes formatBudget output. */
export function splitMoney(formatted: string) {
  const match = /^(.*?)([KMBT])$/.exec(formatted);
  return match
    ? { value: match[1], unit: scaleWords[match[2]] }
    : { value: formatted, unit: "" };
}

/** "$64.4 billion": money in display figures, titles and sentences that
 * stand alone. Lists, rows and bars keep the short "$64.4B". Takes
 * formatBudget output. */
export function longMoney(formatted: string) {
  const { value, unit } = splitMoney(formatted);
  return unit ? `${value} ${unit}` : value;
}
