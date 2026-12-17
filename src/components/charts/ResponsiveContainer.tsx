"use client";

import type { ComponentProps } from "react";
import { ResponsiveContainer as RechartsResponsiveContainer } from "recharts";

/** The size of a chart before its box is measured. */
const INITIAL_DIMENSION = { width: 1, height: 1 };

/**
 * The Recharts container of every chart. Recharts starts it at -1 × -1 until
 * the first measure of its box, and logs a size warning for every chart on
 * every page. Starting at 1 × 1 instead draws nothing visible for that first
 * render, and the console stays clear for real size problems.
 */
export function ResponsiveContainer(
  props: ComponentProps<typeof RechartsResponsiveContainer>,
) {
  return (
    <RechartsResponsiveContainer
      initialDimension={INITIAL_DIMENSION}
      {...props}
    />
  );
}
