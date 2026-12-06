"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { sourcesOn } from "@/lib/sources/attrs";

// Own chunk: visitors without ?sources=1 never download the overlay.
const SourceOverlay = dynamic(
  () => import("./SourceOverlay").then((module) => module.SourceOverlay),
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

/** Mount once in the root layout. Renders nothing without ?sources=1. */
export function SourceOverlayLoader() {
  return useSourcesFlag() ? <SourceOverlay /> : null;
}
