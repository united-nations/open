"use client";

import type { ComponentProps } from "react";
import { DetailDrawer as BaseDetailDrawer } from "@un-eosg/ui/components/detail-drawer";

export { DrawerTitle } from "@un-eosg/ui/components/detail-drawer";

/**
 * Open's detail panel: a non-modal side panel that pushes the page on wide
 * screens (see `html[data-detail-panel]` in globals.css), a modal drawer below.
 */
export function DetailDrawer(props: ComponentProps<typeof BaseDetailDrawer>) {
  return <BaseDetailDrawer layout="responsive" {...props} />;
}
