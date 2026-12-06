import type { ComponentProps } from "react";
import { ExpandableCard } from "@/components/ExpandableCard";
import { SHOW_STAFF } from "@/lib/featureFlags";

/**
 * An ExpandableCard that shows only where staff data is enabled (full
 * variant). Staff data comes from CEB Human Resources Statistics.
 */
export function StaffExpandableCard(
  props: ComponentProps<typeof ExpandableCard>,
) {
  return SHOW_STAFF ? <ExpandableCard {...props} /> : null;
}
