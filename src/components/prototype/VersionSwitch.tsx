"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { selectVersion, type VersionSet } from "./registry";

/** Renders the version that `?view=` selects. The static HTML holds the
 * default version (the Suspense fallback); in the browser the chosen one
 * replaces it. All versions are rendered on the server and passed in. The
 * fallback has its own boundary: a default version that reads the URL
 * (useSearchParams) renders in the browser only, and the static export
 * does not fail. */
export function VersionSwitch({
  set,
  views,
}: {
  set: VersionSet;
  views: Record<string, ReactNode>;
}) {
  return (
    <Suspense fallback={<Suspense>{views[set.defaultId]}</Suspense>}>
      <Selected set={set} views={views} />
    </Suspense>
  );
}

function Selected({
  set,
  views,
}: {
  set: VersionSet;
  views: Record<string, ReactNode>;
}) {
  const id = selectVersion(set, useSearchParams().get("view"));
  return views[id] ?? views[set.defaultId];
}
