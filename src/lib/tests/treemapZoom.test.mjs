import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

// The zoom logic ships in Open's patch of @un-eosg/ui (patches/@un-eosg__ui@0.1.5.patch).
const {
  layoutGroupedTreemap,
  resolveTreemapZoom,
  treemapAreaError,
  OTHER_ROWS_KEY,
} = await moduleAt("node_modules/@un-eosg/ui/lib/grouped-treemap-layout.ts");
const { TREEMAP_ROW_BAND_HEIGHT: BAND } = await moduleAt(
  "src/components/charts/treemapSizing.ts",
);

/** Rows in the form GroupedTreemap passes to the layout. */
function rows(groups) {
  return Object.entries(groups).map(([key, values]) => ({
    key,
    subgroups: [
      {
        key: `${key}__direct-leaves`,
        leaves: values.map((value, index) => ({
          key: `${key}\u001f${key}__direct-leaves\u001f${index}`,
          value,
        })),
      },
    ],
  }));
}

const BOUNDS = { x: 0, y: 0, width: 1000, height: 650 };
// GroupedTreemap keeps a breadcrumb strip (band height + 4) above a zoomed level.
const ZOOMED = { x: 0, y: BAND + 4, width: 1000, height: 650 - BAND - 4 };
const OPTIONS = { rowBandHeight: BAND, rowGap: 0 };

const tiles = (layout) =>
  layout.flatMap((row) => row.subgroups.flatMap((subgroup) => subgroup.leaves));
const area = (rect) => rect.width * rect.height;
const inside = (rect, outer, epsilon = 1e-6) =>
  rect.x >= outer.x - epsilon &&
  rect.y >= outer.y - epsilon &&
  rect.x + rect.width <= outer.x + outer.width + epsilon &&
  rect.y + rect.height <= outer.y + outer.height + epsilon;

// One big group and many small ones: the small rows merge into "Other".
const SKEWED = rows({
  big: [9000, 4000, 2000, 1000],
  mid: [1500, 600, 300, 20, 5],
  s1: [60, 30],
  s2: [40, 25, 10],
  s3: [30, 5],
  s4: [20],
  s5: [12, 3],
});

test("no path: the top level, as without zoom", () => {
  const zoom = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, []);
  assert.deepEqual(zoom.path, []);
  assert.deepEqual(zoom.steps, []);
  assert.deepEqual(zoom.layout, layoutGroupedTreemap(SKEWED, BOUNDS, OPTIONS));
  assert.deepEqual(
    zoom.rowKeys,
    SKEWED.map((row) => row.key),
  );
});

test("a row key shows only that row, and its small tiles become large", () => {
  const top = layoutGroupedTreemap(SKEWED, BOUNDS, OPTIONS);
  const zoom = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, ["mid"]);
  assert.deepEqual(zoom.path, ["mid"]);
  assert.deepEqual(zoom.rowKeys, ["mid"]);
  assert.equal(zoom.layout.length, 1);
  const [row] = zoom.layout;
  assert.equal(row.key, "mid");
  assert.ok(inside(row.rect, ZOOMED), "the row stays below the breadcrumb");
  assert.equal(row.band.y, ZOOMED.y, "the group label stays above the tiles");
  const before = new Map(tiles(top).map((leaf) => [leaf.key, area(leaf.rect)]));
  for (const leaf of tiles(zoom.layout)) {
    assert.ok(leaf.rect.y >= row.band.y + BAND - 1e-6, "tile under band");
    assert.ok(
      area(leaf.rect) > 2 * before.get(leaf.key),
      `${leaf.key} grows on zoom`,
    );
  }
  // The tiles fill the zoomed plot below the band.
  const filled = tiles(zoom.layout).reduce(
    (sum, leaf) => sum + area(leaf.rect),
    0,
  );
  assert.ok(Math.abs(filled - ZOOMED.width * (ZOOMED.height - BAND)) < 1);
  assert.ok(treemapAreaError(zoom.layout) < 1e-9);
});

test("the other row zooms into its member rows, each with its own band", () => {
  const top = layoutGroupedTreemap(SKEWED, BOUNDS, OPTIONS);
  const other = top.find((row) => row.key === OTHER_ROWS_KEY);
  assert.ok(other, "the small rows merge at the top level");
  const zoom = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, [
    OTHER_ROWS_KEY,
  ]);
  assert.deepEqual(zoom.path, [OTHER_ROWS_KEY]);
  assert.deepEqual(zoom.steps, [
    { key: OTHER_ROWS_KEY, rowKeys: other.memberKeys },
  ]);
  assert.deepEqual(zoom.rowKeys, other.memberKeys);
  const drawn = new Set(
    zoom.layout.flatMap((row) => row.memberKeys ?? [row.key]),
  );
  assert.deepEqual([...drawn].sort(), [...other.memberKeys].sort());
  for (const row of zoom.layout) {
    assert.ok(row.band, "each zoomed row keeps a label band");
    assert.ok(inside(row.rect, ZOOMED));
  }
  assert.ok(treemapAreaError(zoom.layout) < 0.02);
});

test("a member of the other row zooms in from the other level or directly", () => {
  const top = layoutGroupedTreemap(SKEWED, BOUNDS, OPTIONS);
  const member = top.find((row) => row.key === OTHER_ROWS_KEY).memberKeys[0];
  const viaOther = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, [
    OTHER_ROWS_KEY,
    member,
  ]);
  assert.deepEqual(viaOther.path, [OTHER_ROWS_KEY, member]);
  assert.deepEqual(viaOther.rowKeys, [member]);
  // A URL keeps only the row key: it resolves from the top as well.
  const direct = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, [member]);
  assert.deepEqual(direct.path, [member]);
  assert.deepEqual(direct.layout, viaOther.layout);
});

test("nested other rows: a zoomed level can merge its own small rows", () => {
  const many = rows(
    Object.fromEntries([
      ["huge", [100000]],
      ...Array.from({ length: 30 }, (_, index) => [
        `r${String(index).padStart(2, "0")}`,
        [1000 / (index + 1) ** 2],
      ]),
    ]),
  );
  const first = resolveTreemapZoom(many, BOUNDS, ZOOMED, OPTIONS, [
    OTHER_ROWS_KEY,
  ]);
  assert.deepEqual(first.path, [OTHER_ROWS_KEY]);
  const inner = first.layout.find((row) => row.key === OTHER_ROWS_KEY);
  assert.ok(inner, "the zoomed level merges its smallest rows again");
  const second = resolveTreemapZoom(many, BOUNDS, ZOOMED, OPTIONS, [
    OTHER_ROWS_KEY,
    OTHER_ROWS_KEY,
  ]);
  assert.deepEqual(second.path, [OTHER_ROWS_KEY, OTHER_ROWS_KEY]);
  assert.deepEqual(second.rowKeys, inner.memberKeys);
});

test("invalid steps end the path at the deepest valid level", () => {
  const unknown = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, ["nope"]);
  assert.deepEqual(unknown.path, []);
  assert.deepEqual(
    unknown.layout,
    layoutGroupedTreemap(SKEWED, BOUNDS, OPTIONS),
  );
  // A row is the last step: later keys are ignored.
  const extra = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, OPTIONS, [
    "big",
    "mid",
  ]);
  assert.deepEqual(extra.path, ["big"]);
  // No other row at this size (few, similar rows): the step is not valid.
  const even = rows({ a: [10, 5], b: [9, 4], c: [8, 3] });
  const noOther = resolveTreemapZoom(even, BOUNDS, ZOOMED, OPTIONS, [
    OTHER_ROWS_KEY,
  ]);
  assert.deepEqual(noOther.path, []);
  // A row whose leaves are all filtered out (search) cannot be zoomed.
  const empty = rows({ a: [10], b: [0, -3] });
  assert.deepEqual(
    resolveTreemapZoom(empty, BOUNDS, ZOOMED, OPTIONS, ["b"]).path,
    [],
  );
});

test("a chart with one row does not zoom", () => {
  const single = rows({ only: [5, 4, 3] });
  const zoom = resolveTreemapZoom(single, BOUNDS, ZOOMED, OPTIONS, ["only"]);
  assert.deepEqual(zoom.path, []);
  assert.deepEqual(zoom.layout, layoutGroupedTreemap(single, BOUNDS, OPTIONS));
});

test("ordered bands (input order) zoom the same way", () => {
  const options = { ...OPTIONS, rowOrder: "input", orderedBands: true };
  const zoom = resolveTreemapZoom(SKEWED, BOUNDS, ZOOMED, options, ["s2"]);
  assert.deepEqual(zoom.path, ["s2"]);
  assert.equal(zoom.layout.length, 1);
  assert.ok(inside(zoom.layout[0].rect, ZOOMED));
  assert.ok(treemapAreaError(zoom.layout) < 1e-9);
});

test("a resize that removes the other row ends an other path", () => {
  const top = layoutGroupedTreemap(SKEWED, BOUNDS, OPTIONS);
  assert.ok(top.some((row) => row.key === OTHER_ROWS_KEY));
  const tall = { x: 0, y: 0, width: 1000, height: 40000 };
  const tallZoomed = { ...tall, y: BAND + 4, height: tall.height - BAND - 4 };
  const zoom = resolveTreemapZoom(SKEWED, tall, tallZoomed, OPTIONS, [
    OTHER_ROWS_KEY,
  ]);
  assert.deepEqual(zoom.path, []);
});

test("?group= keeps one row key; other keys and the hash stay", async () => {
  const { zoomPathFromSearch, withZoomPath, ZOOM_PARAM } = await moduleAt(
    "src/lib/zoomParam.ts",
  );
  assert.equal(ZOOM_PARAM, "group");
  assert.deepEqual(
    zoomPathFromSearch("?year=2024&group=Funds%20and%20Programmes"),
    ["Funds and Programmes"],
  );
  assert.deepEqual(zoomPathFromSearch("?year=2024"), []);
  assert.deepEqual(zoomPathFromSearch(`?group=${OTHER_ROWS_KEY}`), []);
  assert.equal(
    withZoomPath("/system/organizations/?year=2024#entity=WFP", [
      "Specialized agencies",
    ]),
    "/system/organizations/?year=2024&group=Specialized+agencies#entity=WFP",
  );
  // A merged level depends on the screen size: the URL keeps its row only.
  assert.equal(
    withZoomPath("/x/?group=a&year=2024", [OTHER_ROWS_KEY]),
    "/x/?year=2024",
  );
  assert.equal(
    withZoomPath("/x/?year=2024", [OTHER_ROWS_KEY, "r07"]),
    "/x/?year=2024&group=r07",
  );
  assert.equal(withZoomPath("/x/?group=a", []), "/x/");
});
