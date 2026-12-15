import type { DotItemDotProps } from "recharts/types/util/types";
import { isIsolatedPoint } from "./trendCoverage";

/**
 * A Recharts `dot` that marks only isolated points. With connectNulls off, a
 * reported value between two missing years otherwise draws nothing.
 */
export function isolatedDot(
  rows: readonly object[],
  key: string,
  color: string,
) {
  function renderDot({ cx, cy, index }: DotItemDotProps) {
    if (
      typeof cx !== "number" ||
      typeof cy !== "number" ||
      !isIsolatedPoint(rows, index, key)
    )
      return null;
    return (
      <circle
        key={`${key}-${index}`}
        cx={cx}
        cy={cy}
        r={3.5}
        fill={color}
        stroke="white"
        strokeWidth={1.5}
      />
    );
  }
  return renderDot;
}
