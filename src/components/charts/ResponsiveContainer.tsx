"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { ResponsiveContainer as RechartsResponsiveContainer } from "recharts";
import { nearestHeadingText } from "@/components/charts/chartName";

/** The size of a chart before its box is measured. */
const INITIAL_DIMENSION = { width: 1, height: 1 };

/**
 * The Recharts container of every chart. Recharts starts it at -1 × -1 until
 * the first measure of its box, and logs a size warning for every chart on
 * every page. Starting at 1 × 1 instead draws nothing visible for that first
 * render, and the console stays clear for real size problems.
 *
 * Recharts exposes the chart as a keyboard `application`. It gets a name:
 * `label`, or else the text of the nearest heading before the chart.
 */
export function ResponsiveContainer({
  label,
  ...props
}: ComponentProps<typeof RechartsResponsiveContainer> & { label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = box.current;
    if (!container) return;
    // Recharts draws the surface after the first measure, and draws it again
    // when the chart changes: name each new surface.
    const name = () => {
      const surface = container.querySelector(".recharts-wrapper > svg");
      if (!surface) return;
      const text = label ?? nearestHeadingText(container);
      const current = surface.getAttribute("aria-label");
      if (text && current !== text) surface.setAttribute("aria-label", text);
      if (!text && current !== null) surface.removeAttribute("aria-label");
    };
    name();
    const observer = new MutationObserver(name);
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [label]);
  return (
    <RechartsResponsiveContainer
      ref={box}
      initialDimension={INITIAL_DIMENSION}
      {...props}
    />
  );
}
