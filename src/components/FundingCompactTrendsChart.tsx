import { formatCompactValue } from "@/lib/fundingCompact";
import type { FundingCompactIndicator } from "@/types";

export function FundingCompactTrendsChart({
  indicator,
  mode = "calculated",
}: {
  indicator: FundingCompactIndicator;
  mode?: "calculated" | "reported";
}) {
  const raw =
    mode === "calculated"
      ? (indicator.calculation?.observations ?? [])
      : indicator.observations;
  const observations = raw.filter(
    (point): point is typeof point & { year: number } => point.year !== null,
  );
  const values = observations.flatMap((point) =>
    point.value === null ? [] : [point.value],
  );
  if (!values.length) return null;
  const target = indicator.target;
  const firstYear = Math.min(2019, ...observations.map((point) => point.year));
  const lastYear = Math.max(
    2028,
    target.year ?? 2028,
    ...observations.map((point) => point.year),
  );
  const width = 360;
  const left = 52;
  const right = 346;
  const top = 12;
  const bottom = 133;
  const minimum = Math.min(0, ...values);
  // A target amount belongs on the reported series only. Related source data
  // have different scopes and must not be presented as progress to this target.
  const maximum = Math.max(
    1,
    ...values,
    ...(mode === "reported" && target.value !== null ? [target.value] : []),
  );
  const padding = (maximum - minimum) * 0.12;
  const low = minimum < 0 ? minimum - padding : 0;
  const high = maximum + padding;
  const x = (year: number) =>
    left + ((year - firstYear) / (lastYear - firstYear + 0.5)) * (right - left);
  const y = (value: number) =>
    bottom - ((value - low) / (high - low)) * (bottom - top);
  let connected = false;
  const path = observations
    .map((point) => {
      if (point.value === null) {
        connected = false;
        return "";
      }
      const segment = `${connected ? "L" : "M"}${x(point.year)},${y(point.value)}`;
      connected = true;
      return segment;
    })
    .join(" ");
  const ticks = [...new Set([firstYear, 2019, 2024, lastYear])];
  return (
    <svg
      viewBox={`0 0 ${width} 165`}
      role="img"
      className="mt-3 w-full"
      aria-label={`${mode === "calculated" ? indicator.calculation?.label : "Published framework"}: ${indicator.title}. ${observations.map((point) => `${point.year}: ${formatCompactValue(point.value, indicator.unit)}`).join(", ")}. First Compact 2019; renewed 2024; target year ${target.year ?? "not set"}.`}
    >
      <title>
        {indicator.title} —{" "}
        {mode === "calculated"
          ? "original source data"
          : "reported framework values"}
      </title>
      {[minimum, maximum].map((tick) => (
        <g key={tick}>
          <line
            x1={left}
            x2={right}
            y1={y(tick)}
            y2={y(tick)}
            stroke="#e5e7eb"
          />
          <text
            x={left - 7}
            y={y(tick) + 4}
            textAnchor="end"
            fontSize="11"
            fill="#6b7280"
          >
            {formatCompactValue(tick, indicator.unit)}
          </text>
        </g>
      ))}
      {[2019, 2024].map((year) => (
        <line
          key={year}
          data-milestone={year}
          x1={x(year)}
          x2={x(year)}
          y1={top}
          y2={bottom}
          stroke="#cbd5e1"
          strokeDasharray="3 4"
        >
          <title>
            {year === 2019
              ? "2019 · first Compact"
              : "May 2024 · renewed Compact"}
          </title>
        </line>
      ))}
      {target.year !== null && (
        <line
          data-milestone="target"
          x1={x(target.year)}
          x2={x(target.year)}
          y1={top}
          y2={bottom}
          stroke="#64748b"
          strokeDasharray="3 4"
        >
          <title>{target.year} · Compact target date</title>
        </line>
      )}
      <path d={path} stroke="#009edb" strokeWidth="2.5" fill="none" />
      {observations
        .filter((point) => point.value !== null)
        .map((point) => (
          <circle
            key={point.year}
            cx={x(point.year)}
            cy={y(point.value!)}
            r="3"
            fill="#009edb"
            stroke="white"
            strokeWidth="1"
          >
            <title>
              {point.year}: {formatCompactValue(point.value, indicator.unit)}
            </title>
          </circle>
        ))}
      {mode === "reported" && target.year !== null && target.value !== null && (
        <path
          d={`M${x(target.year)},${y(target.value) - 4}l4,4l-4,4l-4,-4Z`}
          fill="white"
          stroke="#64748b"
          strokeWidth="1.5"
        >
          <title>
            Target: {formatCompactValue(target.value, indicator.unit)} in{" "}
            {target.year}
          </title>
        </path>
      )}
      {ticks.map((year) => (
        <text
          key={year}
          x={x(year)}
          y="156"
          textAnchor="middle"
          fontSize="11"
          fill="#6b7280"
        >
          {year}
        </text>
      ))}
    </svg>
  );
}
