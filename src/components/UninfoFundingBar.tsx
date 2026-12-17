import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import type { UninfoMetricKey } from "@/lib/data";
interface UninfoFundingBarProps {
  required: number;
  available: number;
  spent: number;
  /** Metrics the source did not report: shown as "Not reported", no bar. */
  notReported?: UninfoMetricKey[];
  /** Partial totals: per metric, how many of `rows` summed rows lack it. */
  notReportedRows?: Partial<Record<UninfoMetricKey, number>>;
  rows?: number;
  showLabels?: boolean;
  color?: string;
  compact?: boolean; // Use fixed width (for tooltips)
}

const NOT_REPORTED = "Not reported";

// Convert hex to rgba for opacity
const hexToRgba = (hex: string, alpha: number): string => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

// UN Blue from globals.css
const UN_BLUE = "#009edb";

export function UninfoFundingBar({
  required,
  available,
  spent,
  notReported = [],
  notReportedRows = {},
  rows,
  showLabels = true,
  color,
  compact = false,
}: UninfoFundingBarProps) {
  const missing = new Set(notReported);
  const formatAmount = (value: number, key: UninfoMetricKey) =>
    missing.has(key) ? NOT_REPORTED : sharedFormatBudget(value);
  const max = Math.max(1, required, available, spent);
  const pct = (value: number, key: UninfoMetricKey) =>
    missing.has(key) ? 0 : Math.max(0, (value / max) * 100);
  const requiredPct = pct(required, "required");
  const availablePct = pct(available, "available");
  const spentPct = pct(spent, "spent");

  const baseColor = color || UN_BLUE;
  const spentColor = baseColor;
  const availColor = hexToRgba(baseColor, 0.35);

  const bars = [
    {
      label: "Required",
      fullLabel: "Required resources",
      key: "required" as const,
      pct: requiredPct,
      value: required,
      bgColor: "#e5e7eb",
    },
    {
      label: "Available",
      fullLabel: "Available resources",
      key: "available" as const,
      pct: availablePct,
      value: available,
      bgColor: availColor,
    },
    {
      label: "Expenditure",
      fullLabel: "Expenditure",
      key: "spent" as const,
      pct: spentPct,
      value: spent,
      bgColor: spentColor,
    },
  ];

  if (!showLabels) {
    return (
      <div
        className="relative h-2 overflow-hidden rounded-sm bg-gray-100"
        role="img"
        aria-label={`Required resources ${formatAmount(required, "required")}, available resources ${formatAmount(available, "available")}, expenditure ${formatAmount(spent, "spent")}`}
      >
        {/* Share one origin and scale. Largest first keeps smaller reported
            amounts visible even when the source violates the usual ordering. */}
        {[...bars]
          .sort((a, b) => b.pct - a.pct)
          .map((b) => (
            <div
              key={b.label}
              data-resource={b.label}
              data-value={b.value}
              className="absolute inset-y-0 start-0 rounded-sm"
              style={{ width: `${b.pct}%`, backgroundColor: b.bgColor }}
            />
          ))}
      </div>
    );
  }

  // Compact mode for tooltips - fixed widths
  if (compact) {
    return (
      <div className="w-56">
        {bars.map((b) => (
          <div
            key={b.label}
            className="mb-1.5 flex items-center gap-2 last:mb-0"
          >
            <span className="w-16 flex-shrink-0 text-xs text-gray-600">
              {b.label}
            </span>
            <div className="h-2 w-20 overflow-hidden rounded-sm bg-gray-100">
              <div
                className="h-full"
                style={{ width: `${b.pct}%`, backgroundColor: b.bgColor }}
              />
            </div>
            <span className="w-16 flex-shrink-0 text-right text-xs text-gray-500">
              {formatAmount(b.value, b.key)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  // Full width mode for main display - aligned with entity bars (w-20 label, gap-2, w-20 amount)
  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500">
        Funding gap is required resources less available resources. The
        difference between available resources and reported expenditure is also
        shown.
      </p>
      {missing.size === 0 &&
        (available > required ||
          spent > available ||
          Math.min(required, available, spent) < 0) && (
          <p className="text-xs text-gray-500">
            The source can show expenditure above available resources or
            available resources above requirements. Negative amounts have no bar
            area.
          </p>
        )}
      {bars.map((b) => (
        <div key={b.label} className="flex items-center gap-2">
          <span className="w-24 flex-shrink-0 text-xs text-gray-600">
            {b.fullLabel}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-gray-100">
            <div
              className="h-full"
              style={{ width: `${b.pct}%`, backgroundColor: b.bgColor }}
            />
          </div>
          <span className="w-20 flex-shrink-0 text-right text-xs text-gray-500">
            {formatAmount(b.value, b.key)}
          </span>
        </div>
      ))}
      {bars.map((b) => {
        const lacking = notReportedRows[b.key];
        if (!lacking || missing.has(b.key) || rows === undefined) return null;
        return (
          <p key={b.label} className="text-xs text-gray-500">
            {b.fullLabel}: partial, {rows - lacking} of {rows} rows reported.
            The total is the sum of the reported rows only.
          </p>
        );
      })}
    </div>
  );
}
