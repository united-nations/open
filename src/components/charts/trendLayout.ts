export const TREND_CHART_HEIGHT = 280;
export const TREND_CHART_MARGIN = { top: 16, right: 5, left: 5, bottom: 5 };

/**
 * The value axis of the trend charts: small grey labels on the right,
 * outside the plot, so that they never cover lines or areas. The axis takes
 * the width of its longest label.
 */
export function trendYAxisProps(fontSize = 11) {
  return {
    orientation: "right",
    width: "auto",
    tick: { fontSize, fill: "#6b7280" },
    tickMargin: 4,
    tickLine: false,
    axisLine: false,
  } as const;
}
