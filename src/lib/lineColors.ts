/**
 * Line colors for compare charts, where the user selects the series. The
 * colors are far apart in hue and lightness, so that no two selected lines
 * look the same.
 */
export const COMPARE_LINE_COLORS = [
  "#009edb", // UN blue
  "#e5704b", // orange
  "#1e3a5f", // navy
  "#d7aa17", // gold
  "#6c5b7b", // purple
  "#4a7c7e", // faded jade
  "#c0587e", // rose
  "#72bf44", // green
  "#a0665c", // au chico
  "#495057", // trout
] as const;

/**
 * One color per selected id, in selection order, different from the colors
 * of the ids before it. An id gets its preferred color (for example its
 * group color) when no earlier id has it; else the first free palette color.
 * Past ten selections, colors repeat.
 */
export function distinctLineColors(
  ids: readonly string[],
  preferred?: (id: string) => string | undefined,
): Record<string, string> {
  const colors: Record<string, string> = {};
  const taken = new Set<string>();
  ids.forEach((id, index) => {
    const wanted = preferred?.(id);
    const color =
      wanted !== undefined && !taken.has(wanted)
        ? wanted
        : (COMPARE_LINE_COLORS.find((candidate) => !taken.has(candidate)) ??
          COMPARE_LINE_COLORS[index % COMPARE_LINE_COLORS.length]);
    colors[id] = color;
    taken.add(color);
  });
  return colors;
}
