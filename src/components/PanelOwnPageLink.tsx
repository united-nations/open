"use client";

import { PanelLinkArrow } from "@/components/PanelLinkArrow";
import { useOwnPageLink, type SystemPanelKind } from "@/hooks/usePanelLink";

/**
 * A System panel opens in place on every System page; this line, at the top
 * of the panel, leads to the page of its own chart. It shows nothing there.
 */
export function PanelOwnPageLink({
  drawer,
  value,
  name,
}: {
  drawer: SystemPanelKind;
  /** The value of the panel's hash, e.g. "UNICEF" or "UKR". */
  value: string;
  /** The item's name as the panel title shows it. */
  name: string;
}) {
  const link = useOwnPageLink(drawer, value);
  if (!link) return null;
  return (
    <p className="mb-3">
      <a
        href={link.href}
        onClick={link.onClick}
        className="group inline-flex items-center gap-1.5 text-sm text-un-blue-text underline underline-offset-2"
      >
        {name} on the {link.page} page
        <PanelLinkArrow />
      </a>
    </p>
  );
}
