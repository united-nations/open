"use client";

import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { SidebarControls } from "@/components/SidebarControls";

/**
 * The panel of a link whose item is not in the data (a mistyped or outdated
 * link). It says so, in place of a panel that does not open. An item that is
 * in the data of other years opens its own panel, with a year notice.
 */
export function PanelNotFound({
  value,
  what,
  onClose,
}: {
  /** The value of the link, as the reader sees it in the address. */
  value: string;
  /** What the link names, e.g. "organization". */
  what: string;
  onClose: () => void;
}) {
  const titleId = "panel-not-found-title";
  return (
    <DetailDrawer titleId={titleId} onClose={onClose} swipeToClose>
      <FinancialDetailPanel
        title={<DrawerTitle>{value}</DrawerTitle>}
        titleId={titleId}
        controls={<SidebarControls onClose={onClose} closeLabel="Close" />}
      >
        <p role="status" className="text-sm text-gray-700">
          No {what} with the name or code “{value}” is in the data on this page.
          The link can be incomplete or out of date. Use the search to find the{" "}
          {what}.
        </p>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
