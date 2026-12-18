"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  selectVersion,
  versionHref,
  versionSetFor,
  type VersionSet,
} from "./registry";

/** Renders the version that `?view=` selects. The static HTML holds the
 * default version (the Suspense fallback); in the browser the chosen one
 * replaces it. All versions are rendered on the server and passed in. The
 * fallback has its own boundary: a default version that reads the URL
 * (useSearchParams) renders in the browser only, and the static export
 * does not fail. Ported from branch redesign/versions. */
export function VersionSwitch({
  set,
  views,
}: {
  set: VersionSet;
  views: Record<string, ReactNode>;
}) {
  const others = set.options
    .map((option) => option.id)
    .filter((id) => id !== set.defaultId);
  // Before first paint: if ?view= asks for another version, hide the
  // default version in the static HTML until the chosen one renders (no
  // flash of the default version).
  const early = `if(${JSON.stringify(others)}.includes(new URLSearchParams(location.search).get("view")))document.documentElement.setAttribute("data-version-pending","")`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: early }} />
      <style
        dangerouslySetInnerHTML={{
          __html:
            "html[data-version-pending] [data-version-fallback]{display:none}",
        }}
      />
      <Suspense
        fallback={
          <div data-version-fallback="" className="contents">
            <Suspense>{views[set.defaultId]}</Suspense>
          </div>
        }
      >
        <Selected set={set} views={views} />
      </Suspense>
    </>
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

/**
 * The small version switch: one link per version of this page. Tooling for
 * the owner's comparison, not part of the page design; it renders nothing
 * on pages without versions and in the `landing` profile.
 */
export function VersionLinks({ className }: { className?: string }) {
  const { path, set } = versionSetFor(usePathname());
  if (!set) return null;
  return (
    <nav
      aria-label="Page versions"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-xs text-gray-600",
        className,
      )}
    >
      <span className="me-1">Version:</span>
      <Suspense
        fallback={
          <Links set={set} path={path} active={set.defaultId} search="" />
        }
      >
        <ActiveLinks set={set} path={path} />
      </Suspense>
    </nav>
  );
}

function ActiveLinks({ set, path }: { set: VersionSet; path: string }) {
  const params = useSearchParams();
  return (
    <Links
      set={set}
      path={path}
      active={selectVersion(set, params.get("view"))}
      search={params.toString()}
    />
  );
}

function Links({
  set,
  path,
  active,
  search,
}: {
  set: VersionSet;
  path: string;
  active: string;
  search: string;
}) {
  return set.options.map((option) => {
    const selected = option.id === active;
    return (
      <Link
        key={option.id}
        href={versionHref(set, path, option.id, search)}
        scroll={false}
        title={option.description}
        aria-current={selected ? "page" : undefined}
        className={cn(
          "inline-flex h-7 items-center rounded-full px-3 whitespace-nowrap ring-1 ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue",
          selected
            ? "bg-gray-900 font-semibold text-white ring-gray-900"
            : "ring-gray-300 hover:bg-gray-100 hover:text-gray-900",
        )}
      >
        {option.label}
      </Link>
    );
  });
}
