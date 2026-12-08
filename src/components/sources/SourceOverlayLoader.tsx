"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { sourcesOn, withSources } from "@/lib/sources/attrs";

// Own chunk: visitors without ?sources=1 never download the overlay.
const SourceOverlayRoot = dynamic(
  () => import("./SourceOverlay").then((module) => module.SourceOverlayRoot),
  { ssr: false },
);

/** Fired by SourcesToggle and by anything else that changes ?sources. */
export const SOURCES_CHANGE_EVENT = "sources-change";

export function useSourcesFlag(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(sourcesOn(window.location.search));
    read();
    window.addEventListener("popstate", read);
    window.addEventListener(SOURCES_CHANGE_EVENT, read);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener(SOURCES_CHANGE_EVENT, read);
    };
  }, []);
  return on;
}

/**
 * A small toggle for a prototype bar (as in Results and Mandates). Turning
 * it on reloads the page: parts register only while ?sources=1 is set, so
 * numbers rendered before would have none. Turning it off needs no reload.
 */
export function SourcesToggle({ className }: { className?: string }) {
  const on = useSourcesFlag();
  const toggle = useCallback(() => {
    const next = withSources(window.location.href, !on);
    if (!on) {
      window.location.assign(next);
      return;
    }
    window.history.replaceState(window.history.state, "", next);
    window.dispatchEvent(new Event(SOURCES_CHANGE_EVENT));
  }, [on]);
  return (
    <button
      type="button"
      className={className}
      aria-pressed={on}
      onClick={toggle}
      title="Show where each element comes from (developer overlay)"
    >
      Sources {on ? "on" : "off"}
    </button>
  );
}

/** Mount once in the root layout. Renders nothing without ?sources=1. */
export function SourceOverlayLoader() {
  return useSourcesFlag() ? <SourceOverlayRoot /> : null;
}
