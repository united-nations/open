"use client";

import type { GroupedTreemapListOptions } from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LIST_FILTER_MIN_ITEMS,
  LIST_FILTER_PARAM,
  listItemMatches,
} from "@/lib/listFilter";
import { withQueryParam } from "@/lib/urlParams";

/**
 * The List view options of every chart: all rows (so that the browser's find
 * sees them), group names as headings, rank and share on each row, and a
 * "Filter this list" field for long lists.
 *
 * With `param`, the filter text is kept in the URL (`?filter=`), so that a
 * filtered list can be shared. It is read after hydration, because the
 * static HTML has no query; changes
 * replace the history entry. Without `param` (a second list on the same
 * page, or a list in a side panel), the text is local.
 */
export function useListOptions(
  param: string | null = LIST_FILTER_PARAM,
): GroupedTreemapListOptions {
  const [value, setValue] = useState("");
  useEffect(() => {
    if (!param) return;
    const initial = new URLSearchParams(window.location.search).get(param);
    // Reading the URL once after hydration; later changes come from the field.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initial) setValue(initial);
  }, [param]);
  const onChange = useCallback(
    (next: string) => {
      setValue(next);
      if (!param) return;
      const href = withQueryParam(
        window.location.href,
        param,
        next.trim() ? next : null,
      );
      window.history.replaceState(window.history.state, "", href);
    },
    [param],
  );
  return useMemo(
    () => ({
      pageSize: null,
      headingLevel: 3,
      rank: true,
      share: true,
      filter: {
        value,
        onChange,
        label: "Filter this list",
        placeholder: "Filter by name",
        minItems: LIST_FILTER_MIN_ITEMS,
        matches: listItemMatches,
      },
      labels: {
        count: (shown: number, total: number) =>
          shown === total ? `${total} items` : `${shown} of ${total} items`,
      },
    }),
    [value, onChange],
  );
}
