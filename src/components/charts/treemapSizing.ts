/**
 * Shared plot height of the big charts on all data pages (treemaps of the UN
 * System and the UN Secretariat), group label bands included, so that each
 * chart fits on one screen.
 */
export const BIG_CHART_HEIGHT = 650;
/** Tailwind needs the literal class; keep it equal to BIG_CHART_HEIGHT. */
export const BIG_CHART_HEIGHT_CLASS = "h-[650px]";

/**
 * Height in pixels of the label band above each treemap row (name, total,
 * colour bar). 24px meets the WCAG 2.5.8 minimum target size. Tiles are laid
 * out on the remaining area, so their areas stay in proportion to values.
 */
export const TREEMAP_ROW_BAND_HEIGHT = 24;
