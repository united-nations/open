/**
 * Components that a FAQ can show in its "More detail" part (front matter
 * `embed:`). `src/components/notes/embeds.ts` maps each id to a component.
 */
export const EMBED_IDS = ["secretariat-bridge"] as const;

export type EmbedId = (typeof EMBED_IDS)[number];
