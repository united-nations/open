import { money } from "./model";
import styles from "./orgs.module.css";

/* Small charts of the Organizations version: plain SVG, no library. Missing
 * years stay gaps (a null breaks the line), never zeros. */

type Point = { year: number; value: number | null };

function segments(points: Point[]) {
  const out: Point[][] = [];
  let run: Point[] = [];
  for (const point of points) {
    if (point.value === null) {
      if (run.length) out.push(run);
      run = [];
    } else run.push(point);
  }
  if (run.length) out.push(run);
  return out;
}

/** Expenditure over the years in one line; the chosen year is a dot. */
export function Sparkline({
  points,
  year,
  label,
}: {
  points: Point[];
  year: number;
  label: string;
}) {
  const known = points.filter((point) => point.value !== null);
  if (known.length < 2) return null;
  const width = 120;
  const height = 36;
  const years = points.map((point) => point.year);
  const min = Math.min(...years);
  const span = Math.max(...years) - min || 1;
  const max = Math.max(...known.map((point) => point.value as number), 1);
  const x = (value: number) => ((value - min) / span) * (width - 4) + 2;
  const y = (value: number) =>
    height - 3 - (Math.max(value, 0) / max) * (height - 6);
  const current = points.find((point) => point.year === year);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={styles.sparkline}
      role="img"
      aria-label={label}
    >
      {segments(points).map((run) => (
        <polyline
          key={run[0].year}
          points={run
            .map((point) => `${x(point.year)},${y(point.value as number)}`)
            .join(" ")}
        />
      ))}
      {current?.value != null && (
        <circle cx={x(year)} cy={y(current.value)} r={3} />
      )}
    </svg>
  );
}

/** A stacked bar of parts (financing types, Goals); negative parts are left
 * out of the bar (they stay in the figures next to it). */
export function StackBar({
  parts,
  className,
}: {
  parts: { key: string | number; value: number; color: string }[];
  className?: string;
}) {
  const shown = parts.filter((part) => part.value > 0);
  return (
    <span aria-hidden className={`${styles.stack} ${className ?? ""}`}>
      {shown.map((part) => (
        <span
          key={part.key}
          style={{ flexGrow: part.value, background: part.color }}
        />
      ))}
    </span>
  );
}

/** Revenue and expenditure of one organization over the years, as two
 * lines on one scale, with the chosen year marked. */
export function MoneyTrend({
  rows,
  year,
}: {
  rows: { year: number; revenue: number | null; expenditure: number | null }[];
  year: number;
}) {
  const width = 560;
  const height = 200;
  const pad = { top: 16, right: 12, bottom: 26, left: 52 };
  const years = rows.map((row) => row.year);
  const min = Math.min(...years);
  const span = Math.max(...years) - min || 1;
  const values = rows.flatMap((row) =>
    [row.revenue, row.expenditure].filter((value) => value !== null),
  ) as number[];
  const max = niceMax(Math.max(...values, 1));
  const x = (value: number) =>
    pad.left + ((value - min) / span) * (width - pad.left - pad.right);
  const y = (value: number) =>
    pad.top + (1 - Math.max(value, 0) / max) * (height - pad.top - pad.bottom);
  const line = (key: "revenue" | "expenditure") =>
    segments(rows.map((row) => ({ year: row.year, value: row[key] }))).map(
      (run) => (
        <polyline
          key={`${key}-${run[0].year}`}
          className={styles.trendLine}
          data-series={key}
          points={run
            .map((point) => `${x(point.year)},${y(point.value as number)}`)
            .join(" ")}
        />
      ),
    );
  const ticks = [0, max / 2, max];
  const current = rows.find((row) => row.year === year);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={styles.trend}
      role="img"
      aria-label={`Revenue and expenditure from ${min} to ${min + span}`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(tick)}
            y2={y(tick)}
            className={styles.trendGrid}
          />
          <text x={pad.left - 8} y={y(tick) + 4} className={styles.trendTick}>
            {tick === 0 ? "0" : money(tick)}
          </text>
        </g>
      ))}
      <line
        x1={x(year)}
        x2={x(year)}
        y1={pad.top - 6}
        y2={height - pad.bottom}
        className={styles.trendYear}
      />
      {line("revenue")}
      {line("expenditure")}
      {current?.expenditure != null && (
        <circle
          cx={x(year)}
          cy={y(current.expenditure)}
          r={4}
          className={styles.trendDot}
          data-series="expenditure"
        />
      )}
      {current?.revenue != null && (
        <circle
          cx={x(year)}
          cy={y(current.revenue)}
          r={4}
          className={styles.trendDot}
          data-series="revenue"
        />
      )}
      {[min, min + span].map((value) => (
        <text
          key={value}
          x={x(value)}
          y={height - 6}
          className={styles.trendTick}
          data-anchor={value === min ? "start" : "end"}
        >
          {value}
        </text>
      ))}
    </svg>
  );
}

function niceMax(value: number) {
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10])
    if (step * power >= value) return step * power;
  return 10 * power;
}
