"use client";

import { useEffect } from "react";

/** Recharts runs a chart's onMouseLeave, which hides its tooltip. */
function leaveCharts(except: Node | null) {
  for (const chart of document.querySelectorAll(".recharts-wrapper")) {
    if (except && chart.contains(except)) continue;
    const tooltip = chart.querySelector(".recharts-tooltip-wrapper");
    if (!tooltip || getComputedStyle(tooltip).visibility === "hidden") continue;
    // React treats a mouseout whose related target is outside the chart as
    // the pointer leaving it. Ancestors outside that target get the leave too;
    // no chart ancestor handles it today.
    chart.dispatchEvent(
      new MouseEvent("mouseout", {
        bubbles: true,
        relatedTarget: except ?? document.body,
      }),
    );
  }
}

/**
 * Closes Recharts tooltips on touch screens (and for pens) when a touch
 * starts outside their chart, or when the page scrolls after a touch.
 *
 * A tap shows a Recharts tooltip through emulated mouse events, and Recharts
 * hides it only when the mouse leaves the chart. A later tap elsewhere does
 * not reliably send that leave (iOS Safari sends no mouse events for a tap on
 * plain text), so the tooltip stayed on screen, several charts could show one
 * at the same time, and a tooltip kept in the viewport followed the scroll.
 * Mounted once per page.
 */
export function ChartTooltipTouchDismiss() {
  useEffect(() => {
    // True after a touch on a chart, until the next page scroll closes it.
    let touchedChart = false;
    const onPointerDown = (event: PointerEvent) => {
      // A pen also shows tooltips through emulated mouse events.
      if (event.pointerType === "mouse" || !(event.target instanceof Node))
        return;
      leaveCharts(event.target);
      touchedChart =
        event.target instanceof Element &&
        event.target.closest(".recharts-wrapper") !== null;
    };
    // Only the page scroll: a scroll inside a tooltip does not reach window.
    const onScroll = () => {
      if (!touchedChart) return;
      touchedChart = false;
      leaveCharts(null);
    };
    document.addEventListener("pointerdown", onPointerDown, {
      capture: true,
      passive: true,
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, {
        capture: true,
      });
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return null;
}
