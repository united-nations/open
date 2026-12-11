"use client";

import { useState } from "react";
import type { GroupedTreemapSearch } from "@un-eosg/ui/components/grouped-treemap";

/**
 * The find field of a large chart. The chart keeps its layout: matching
 * tiles are outlined and the others fade, so a match stays where the reader
 * saw it. The List view of the same chart filters its rows.
 */
export function useChartSearch(noun: string): GroupedTreemapSearch {
  const [value, setValue] = useState("");
  return {
    value,
    onChange: setValue,
    mode: "highlight",
    label: `Find ${noun} in this chart`,
    placeholder: `Find ${noun}…`,
  };
}
