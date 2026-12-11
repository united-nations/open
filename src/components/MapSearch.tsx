"use client";

import { useMemo, useState } from "react";
import { SearchInput } from "@un-eosg/ui/components/search-input";
import { foldForFilter } from "@un-eosg/ui/components/ranked-detail-list";

/**
 * Find on a bubble map, as on the treemaps: the map keeps all bubbles, the
 * matching ones stay in full colour and the others fade. `highlighted` goes
 * to the map's `highlightedDataPoints` (point labels); it is undefined while
 * the field is empty.
 */
export function useMapSearch<T extends { label: string }>(
  points: readonly T[],
  text: (point: T) => readonly (string | undefined)[],
  noun: string,
) {
  const [query, setQuery] = useState("");
  const folded = foldForFilter(query);
  const matches = useMemo(
    () =>
      folded
        ? points.filter((point) =>
            foldForFilter(text(point).filter(Boolean).join(" ")).includes(
              folded,
            ),
          )
        : null,
    // `text` is a plain accessor; the points and the query decide the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, folded],
  );
  const highlighted = matches
    ? // An empty list would highlight nothing and dim nothing.
      matches.length
      ? matches.map((point) => point.label)
      : ["\u0000none"]
    : undefined;
  const field = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <SearchInput
        variant="border-bottom"
        aria-label={`Find ${noun} on this map`}
        placeholder={`Find ${noun}…`}
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
        showClear
        onClear={() => setQuery("")}
        className="h-11 w-full text-base sm:h-9 sm:w-48 sm:text-sm"
      />
      {matches && (
        <p role="status" className="text-xs text-gray-600">
          {matches.length === 0
            ? "No matches"
            : `${matches.length} ${matches.length === 1 ? "match" : "matches"} highlighted`}
        </p>
      )}
    </div>
  );
  return { field, highlighted, dimmedOpacity: highlighted ? 0.15 : undefined };
}
