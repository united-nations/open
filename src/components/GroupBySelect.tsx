"use client";

import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";

/** Up to this many choices show side by side; more use a dropdown. */
const MAX_SEGMENTS = 3;

/**
 * The grouping of a chart (how it is split, not what it counts), with a
 * visible "Group by" label. A few choices show as a segmented control, in
 * the same style as the measures, so that every choice is visible and one
 * click away. More choices use a dropdown pill, as the column choices of the
 * financial-flow diagrams. Chart / List is a small icon toggle at the very
 * left of the toolbar.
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
  const select = (next: string) => {
    const option = options.find((item) => item.value === next);
    if (!option) throw new Error(`Unknown grouping: ${next}`);
    onChange(option.value);
  };
  return (
    <div className="flex items-center gap-1.5">
      <span aria-hidden="true" className="text-[0.8125rem] text-gray-700">
        {label}
      </span>
      {options.length <= MAX_SEGMENTS ? (
        <SegmentedControl
          label={label}
          value={value}
          options={options}
          onValueChange={select}
        />
      ) : (
        <FinancialFlowColumnSelect
          compact
          // The trigger's accessible name replaces its text, so it names both.
          label={`${label}: ${options.find((item) => item.value === value)?.label ?? value}`}
          value={value}
          options={options}
          onChange={select}
        />
      )}
    </div>
  );
}
