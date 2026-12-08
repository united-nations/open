"use client";

import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";

/**
 * The grouping of a chart (how it is split, not what it counts): a visible
 * "Group by" label and a dropdown pill, as the column choices of the
 * financial-flow diagrams. Measures use a segmented control; Chart / List is
 * a small icon toggle at the very left of the toolbar.
 */
export function GroupBySelect<T extends string>({
  value,
  options,
  onChange,
  label = "Group by",
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span aria-hidden="true" className="text-[0.8125rem] text-gray-700">
        {label}
      </span>
      <FinancialFlowColumnSelect
        compact
        // The trigger's accessible name replaces its text, so it names both.
        label={`${label}: ${options.find((item) => item.value === value)?.label ?? value}`}
        value={value}
        options={options}
        onChange={(next) => {
          const option = options.find((item) => item.value === next);
          if (!option) throw new Error(`Unknown grouping: ${next}`);
          onChange(option.value);
        }}
      />
    </div>
  );
}
