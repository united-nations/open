export interface SingleYearItem {
  key: string;
  label: string;
  color: string;
  value: number;
}

/**
 * Shown in place of a trend chart when only one year has data: Recharts draws
 * no line or area for a single point.
 */
export function SingleYearFigure({
  year,
  items,
  total,
  formatValue,
}: {
  year: string;
  items: readonly SingleYearItem[];
  /** A total row, with the series listed below it. */
  total?: { label: string; value: number };
  formatValue: (value: number) => string;
}) {
  return (
    <div
      className="text-sm text-gray-700"
      role="group"
      aria-label={`Data for ${year} only`}
    >
      {total ? (
        <>
          <p>
            <span className="font-medium text-gray-900">
              {total.label} {year}:
            </span>{" "}
            {formatValue(total.value)}
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600">
            {items.map((item) => (
              <li key={item.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}: {formatValue(item.value)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <ul className="space-y-0.5">
          {items.map((item) => (
            <li key={item.key} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>
                <span className="font-medium text-gray-900">
                  {item.label} {year}:
                </span>{" "}
                {formatValue(item.value)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-xs text-gray-500">Data for {year} only.</p>
    </div>
  );
}
