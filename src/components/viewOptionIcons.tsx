import {
  LayoutDashboard,
  LayoutGrid,
  List,
  Map as MapIcon,
  Table2,
} from "lucide-react";

/**
 * Icons for the view choice (Chart / Map / List …). The view choice is an
 * icon-only segmented control first in the toolbar, as on the treemaps;
 * the label stays the accessible name and tooltip.
 */
export const viewOptionIcons = {
  chart: <LayoutDashboard aria-hidden="true" />,
  overview: <LayoutGrid aria-hidden="true" />,
  map: <MapIcon aria-hidden="true" />,
  table: <Table2 aria-hidden="true" />,
  list: <List aria-hidden="true" />,
};
