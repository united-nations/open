"use client";
import { useCallback, useEffect, useState } from "react";
import { withZoomPath, zoomPathFromSearch } from "@/lib/zoomParam";

/**
 * Treemap zoom kept in `?group=` for the main chart of a page that already
 * reads its chart state from the URL. Pass the result to GroupedTreemap as
 * `zoomPath` and `onZoomPathChange`. The first client render reads the URL:
 * GroupedTreemap draws no tiles or breadcrumb before it has measured its
 * plot, so the hydrated HTML is the same. Zooming replaces the history
 * entry, so Back still leaves the page or closes the panel.
 */
export function useTreemapZoomParam() {
  const [zoomPath, setZoomPath] = useState<string[]>(() =>
    typeof window === "undefined"
      ? []
      : zoomPathFromSearch(window.location.search),
  );
  // Search opens a group on the same page by pushing a new `?group=` and
  // dispatching hashchange; Back and Forward change it too.
  useEffect(() => {
    const sync = () => setZoomPath(zoomPathFromSearch(window.location.search));
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  const onZoomPathChange = useCallback((path: string[]) => {
    setZoomPath(path);
    const next = withZoomPath(window.location.href, path);
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current)
      window.history.replaceState(window.history.state, "", next);
  }, []);
  return { zoomPath, onZoomPathChange };
}
