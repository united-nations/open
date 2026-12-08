/**
 * Fills of a chart while its breakdown key is active (see ColorKeyDisclosure):
 * the groups lose their hues, and one color means one breakdown item.
 */
export const KEY_ACTIVE_GROUP_COLOR = "var(--color-gray-400)";

/**
 * The text color of a tile while the key is active. The fill of the segment
 * under the label decides: dark text on the light items,
 * white text on the others.
 */
export function keyLabelColor(
  topKey: string | undefined,
  lightKeys: readonly string[],
): string {
  const light = topKey === undefined || lightKeys.includes(topKey);
  return light ? "var(--color-un-black)" : "var(--color-un-white)";
}
