"use client";
import { viewOptionIcons } from "@/components/viewOptionIcons";

import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";

const views = [
  { value: "chart", label: "Chart", icon: viewOptionIcons.chart },
  { value: "map", label: "Map", icon: viewOptionIcons.map },
  { value: "list", label: "List", icon: viewOptionIcons.list },
] as const;

export type LocationView = (typeof views)[number]["value"];

export function LocationViewControl({
  view,
  onViewChange,
}: {
  view: LocationView;
  onViewChange: (view: LocationView) => void;
}) {
  return (
    <SegmentedControl
      label="Geographic view"
      iconOnly
      options={views}
      value={view}
      onValueChange={(value) => {
        const option = views.find((view) => view.value === value);
        if (option) onViewChange(option.value);
      }}
    />
  );
}
