import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { EmbedId } from "../../../content/embeds";

/**
 * Components that a FAQ shows under "More detail" (front matter `embed:`).
 *
 * `null` means "registered, component not built yet": the FAQ shows its text
 * only. Register the component here when it exists; prefer
 * `next/dynamic(() => import(...))` so that pages without it stay small.
 *
 * - `secretariat-bridge`: the CEB → overview bridge (stream S4,
 *   `SecretariatFigureBridge.tsx`).
 */
export const EMBEDS: Record<EmbedId, ComponentType | null> = {
  "secretariat-bridge": dynamic(
    () => import("@/components/SecretariatFigureBridge"),
  ),
};
