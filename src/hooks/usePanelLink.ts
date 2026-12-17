"use client";

import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { useCallback } from "react";
import {
  navigateToSidebar,
  openPanelOnPage,
  PANEL_LINK_ATTRIBUTE,
  type PanelStep,
} from "@/hooks/useDeepLink";
import { DRAWERS, type DrawerKind } from "@/lib/deepLinks";
import { useCarriedQuery } from "@/lib/globalYear";
import { panelHash } from "@/lib/panelHistory";

/**
 * Panels that every UN System page opens in place (PanelHosts), so a link
 * to them from a System page never leaves the page.
 */
const SYSTEM_PANELS = new Set<string>([
  DRAWERS.organization.hash,
  DRAWERS.donor.hash,
  DRAWERS.assessment.hash,
  DRAWERS.goal.hash,
  DRAWERS.function.hash,
  DRAWERS.country.hash,
]);

/** What a row link opens. */
export type PanelLinkTarget =
  /** A drawer kind of the site, on this page or on its own page. */
  | {
      drawer: DrawerKind;
      value: string;
      /** Year for a panel on another page; default: the reader's year. */
      year?: number;
      step?: PanelStep;
    }
  /** A panel of this page by its hash key (budget and fund hierarchies). */
  | { hash: string; value: string; step?: PanelStep };

/** Props of a row link: FinancialPanelRankedRow, FinancialBreakdownRow. */
export interface PanelLinkProps {
  href: string;
  onOpen: (event: MouseEvent<HTMLAnchorElement>) => void;
  linkProps: Record<`data-${string}`, string>;
}

function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function routeOf(path: string) {
  return path.replace(/\/+$/, "") || "/";
}

/**
 * The one way a row in a detail panel opens another panel. The row is a real
 * link (a new tab, a copied link and screen readers work); a plain click
 * opens the panel in place when this page can, or on its own page, and in
 * both cases the back button of the next panel returns here.
 */
export function usePanelLink(): (target: PanelLinkTarget) => PanelLinkProps {
  const pathname = usePathname();
  const router = useRouter();
  const carried = useCarriedQuery();
  return useCallback(
    (target: PanelLinkTarget) => {
      const key =
        "drawer" in target ? DRAWERS[target.drawer].hash : target.hash;
      const hash = panelHash(key, target.value);
      const linkProps = { [PANEL_LINK_ATTRIBUTE]: hash } as Record<
        `data-${string}`,
        string
      >;
      const route = routeOf(pathname);
      const here =
        !("drawer" in target) ||
        routeOf(DRAWERS[target.drawer].route) === route ||
        (SYSTEM_PANELS.has(key) && route.startsWith("/system"));
      if (here)
        return {
          href: hash,
          linkProps,
          onOpen: (event) => {
            if (!plainClick(event)) return;
            event.preventDefault();
            navigateToSidebar(key, target.value, target.step);
          },
        };
      // The reader's year and stage; a target year replaces the year.
      const params = new URLSearchParams(carried);
      if ("year" in target && target.year !== undefined)
        params.set("year", String(target.year));
      const query = params.size ? `?${params}` : "";
      // The router adds the base path; the href attribute needs it for a new
      // tab or a copied link.
      const path = `${DRAWERS[target.drawer].route}/${query}${hash}`;
      return {
        href: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`,
        linkProps,
        onOpen: (event) => {
          if (!plainClick(event)) return;
          event.preventDefault();
          // Another page opens at its top, as any page link does.
          openPanelOnPage(hash, () => router.push(path));
        },
      };
    },
    [pathname, router, carried],
  );
}

/** The props of a plain `<a>` that is a row link (custom rows, prose). */
export function rowLink({ href, onOpen, linkProps }: PanelLinkProps) {
  return { href, onClick: onOpen, ...linkProps };
}
