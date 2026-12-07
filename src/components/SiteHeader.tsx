"use client";

import { SiteHeader as UiSiteHeader } from "@un-eosg/ui/components/site-header";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { HeaderSearchButton } from "@/components/search/SearchTriggers";
import { FEATURES } from "@/lib/featureFlags";
import { useCarriedQuery } from "@/lib/globalYear";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

// Own chunk: the public teaser never loads search.
const OmniSearch = dynamic(
  () => import("@/components/search/OmniSearch").then((m) => m.OmniSearch),
  { ssr: false },
);

const navItems = [
  { href: "/system", label: "UN System Financials" },
  { href: "/secretariat", label: "UN Secretariat Financials" },
  { href: "/about", label: "About" },
];

function withBase(path: string) {
  if (!basePath) return path;
  return path === "/" ? `${basePath}/` : `${basePath}${path}`;
}

export function SiteHeader() {
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const header = wrapper.current?.querySelector("header");
    if (!header) return;
    const update = () =>
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${header.getBoundingClientRect().height}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--site-header-height");
    };
  }, []);
  const pathname = usePathname();
  // The two data sections keep the year and stage the reader set.
  const carried = useCarriedQuery();
  const sectionHref = (href: string) =>
    withBase(href === "/about" ? href : `${href}${carried}`);
  const activePath = pathname.replace(/\/$/, "") || "/";
  const activeItem = navItems.find(
    (item) =>
      activePath === item.href || activePath.startsWith(`${item.href}/`),
  );

  return (
    <div ref={wrapper} className="contents">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-un-blue focus:ring-2 focus:ring-un-blue focus:outline-none"
      >
        Skip to main content
      </a>
      <UiSiteHeader
        // One name, "Open UN" (owner decision; ported from 720e146). The
        // shared header hides the brand half on phones and keeps the
        // descriptor, so the name is the descriptor and the brand stays empty.
        brand=""
        descriptor="Open UN"
        href={withBase("/")}
        homeLabel="Open UN home"
        navItems={(FEATURES.portal ? navItems : []).map((item) => ({
          ...item,
          href: sectionHref(item.href),
        }))}
        activeHref={activeItem ? sectionHref(activeItem.href) : undefined}
        mobileMenuLabel="Open navigation menu"
        emblemPlacement="outboard"
        transparency="low"
        containerClassName="max-w-6xl px-6 md:px-12 lg:px-16"
      >
        {FEATURES.portal && (
          <>
            <HeaderSearchButton />
            <OmniSearch />
          </>
        )}
      </UiSiteHeader>
    </div>
  );
}
