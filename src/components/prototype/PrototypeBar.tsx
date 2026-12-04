"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SourcesToggle,
  sourcesOn,
  withSources,
} from "@/components/look/SourceOverlay";
import { FEATURES } from "@/lib/featureFlags";
import {
  selectVersion,
  versionHref,
  versionSetFor,
  type VersionSet,
} from "./registry";

/** True while the URL has ?sources=1 (the Sources overlay). Follows the
 * toggle (event "sources-change") and the browser history. */
function useSourcesParam() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(sourcesOn(window.location.search));
    read();
    window.addEventListener("popstate", read);
    window.addEventListener("sources-change", read);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener("sources-change", read);
    };
  }, []);
  return on;
}

/** The small prototype switch (as in the Mandates prototype and Results): a
 * dark band under the site header with one link per version and the
 * "Sources" toggle (the provenance overlay, on every page). Tooling, not
 * part of the page design. Version links only on pages with versions
 * (registry.ts); they keep ?sources=1. The
 * band is in the static HTML; the selected version needs `?view`, which a
 * static export knows only in the browser, so that part waits in Suspense
 * and shows the default version until then. */
export function PrototypeBar() {
  const { path, set } = versionSetFor(usePathname());
  if (!FEATURES.portal) return null;
  return (
    <nav
      aria-label="Prototype versions"
      className="bg-[#1b1a17] text-white shadow-[inset_0_-1px_0_rgb(255_255_255/0.08)]"
    >
      {/* On a phone the versions scroll sideways; the fade at the right
          edge shows that more follow. */}
      <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-6 py-2 [scrollbar-width:none] max-md:[mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)] max-md:pe-12 md:px-12 lg:px-16 [&::-webkit-scrollbar]:hidden">
        <p className="me-2 flex shrink-0 items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.12em] text-white/55 uppercase">
          <FlaskConical aria-hidden className="size-3.5" />
          Prototype
        </p>
        {set && (
          <Suspense
            fallback={
              <VersionLinks set={set} path={path} active={set.defaultId} />
            }
          >
            <ActiveVersionLinks set={set} path={path} />
          </Suspense>
        )}
        <SourcesToggle className="ms-auto inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs whitespace-nowrap text-white/80 ring-1 ring-white/15 transition-colors duration-150 ring-inset hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-[#1b1a17]" />
      </div>
    </nav>
  );
}

function ActiveVersionLinks({ set, path }: { set: VersionSet; path: string }) {
  const active = selectVersion(set, useSearchParams().get("view"));
  return <VersionLinks set={set} path={path} active={active} />;
}

function VersionLinks({
  set,
  path,
  active,
}: {
  set: VersionSet;
  path: string;
  active: string;
}) {
  // Accessible name: the short label only; the one-sentence idea is the
  // accessible description (aria-describedby) and the tooltip.
  const sources = useSourcesParam();
  return set.options.map((option) => {
    const selected = option.id === active;
    const descriptionId = `version-${option.id}-description`;
    return (
      <span key={option.id} className="contents">
        <Link
          href={withSources(versionHref(set, path, option.id), sources)}
          scroll={false}
          title={option.description}
          aria-describedby={descriptionId}
          aria-current={selected ? "page" : undefined}
          className={cn(
            "inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue",
            selected
              ? "bg-white font-semibold text-[#1b1a17] shadow-sm"
              : "text-white/80 ring-1 ring-white/15 ring-inset hover:bg-white/10 hover:text-white",
          )}
        >
          {option.label}
        </Link>
        <span id={descriptionId} hidden>
          {option.description}
        </span>
      </span>
    );
  });
}
