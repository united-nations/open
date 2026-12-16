import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

// The layout ships in @un-eosg/ui.
const {
  layoutGroupedTreemap,
  chooseSeparateRowCount,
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

const tiles = (layout) =>
  layout.flatMap((row) => row.subgroups.flatMap((subgroup) => subgroup.leaves));
const inside = (rect, outer, epsilon = 1e-6) =>
  rect.x >= outer.x - epsilon &&
  rect.y >= outer.y - epsilon &&
  rect.x + rect.width <= outer.x + outer.width + epsilon &&
  rect.y + rect.height <= outer.y + outer.height + epsilon;

test("each row has a band above its tiles, and tile areas follow the values", () => {
  const bounds = { x: 0, y: 0, width: 1000, height: 650 };
  const layout = layoutGroupedTreemap(
    rows({ a: [500, 200, 100], b: [300, 120], c: [200, 90, 40] }),
    bounds,
    { rowBandHeight: BAND, rowGap: 0 },
  );
  assert.equal(layout.length, 3);
  for (const row of layout) {
    assert.ok(row.band);
    assert.equal(row.band.height, BAND);
    assert.equal(row.band.y, row.rect.y);
    for (const subgroup of row.subgroups) {
      assert.equal(subgroup.rowKey, row.key);
      for (const leaf of subgroup.leaves) {
        assert.ok(leaf.rect.y >= row.band.y + BAND - 1e-6, "tile under band");
        assert.ok(inside(leaf.rect, row.rect));
      }
    }
  }
  // Net-area layout: no error without gaps.
  assert.ok(treemapAreaError(layout) < 1e-9, String(treemapAreaError(layout)));
  // The plot is filled exactly.
  const last = layout.at(-1);
  assert.ok(Math.abs(last.rect.y + last.rect.height - 650) < 1e-6);
});

test("ordered bands share one band strip and keep exact areas", () => {
  const bounds = { x: 0, y: 0, width: 1200, height: 650 };
  const layout = layoutGroupedTreemap(
    rows({ big: [9000, 3000], mid: [800, 300], small: [40, 30] }),
    bounds,
    { rowOrder: "input", orderedBands: true, minBandHeight: 28, rowGap: 0 },
  );
  const banded = layoutGroupedTreemap(
    rows({ big: [9000, 3000], mid: [800, 300], small: [40, 30] }),
    bounds,
    {
      rowOrder: "input",
      orderedBands: true,
      minBandHeight: 28,
      rowGap: 0,
      rowBandHeight: BAND,
    },
  );
  assert.deepEqual(
    banded.map((row) => row.key),
    layout.map((row) => row.key),
  );
  // "mid" and "small" are too short alone, so they sit side by side.
  const [, mid, small] = banded;
  assert.equal(mid.band.y, small.band.y);
  assert.ok(small.band.x > mid.band.x);
  assert.ok(treemapAreaError(banded) < 1e-9);
});

test("small rows in value order merge into one Other row; one small row stays", () => {
  const values = { a: [6000], b: [3000], c: [600], d: [20], e: [15], f: [10] };
  const bounds = { x: 0, y: 0, width: 800, height: 650 };
  const layout = layoutGroupedTreemap(rows(values), bounds, {
    rowBandHeight: BAND,
    rowGap: 0,
  });
  const other = layout.find((row) => row.key === OTHER_ROWS_KEY);
  assert.ok(other, "Other row exists");
  assert.deepEqual(other.memberKeys, ["d", "e", "f"]);
  assert.deepEqual(other.subgroups.map((subgroup) => subgroup.rowKey).sort(), [
    "d",
    "e",
    "f",
  ]);
  for (const row of layout.filter((row) => row !== other)) {
    assert.ok(
      row.rect.height - BAND >= 28 - 1e-6,
      `${row.key} keeps 28px of tiles`,
    );
  }
  assert.ok(treemapAreaError(layout) < 1e-9);
  // A single small row is not worth an "Other (1)" row.
  const single = layoutGroupedTreemap(
    rows({ a: [6000], b: [3000], c: [20] }),
    bounds,
    { rowBandHeight: BAND, rowGap: 0 },
  );
  assert.equal(single.length, 3);
  assert.ok(!single.some((row) => row.key === OTHER_ROWS_KEY));
});

test("chooseSeparateRowCount keeps the most rows with tall enough tiles", () => {
  // 650px, 4 bands: net 554px; 10% of it is 55px.
  assert.equal(chooseSeparateRowCount([50, 30, 10, 10], 650, 24, 0, 28), 4);
  // Two short rows merge; the 8 % row is tall enough to keep its band.
  assert.equal(chooseSeparateRowCount([90, 8, 1, 1], 650, 24, 0, 28), 2);
  // Never merge exactly one row.
  assert.equal(chooseSeparateRowCount([90, 9, 1], 650, 24, 0, 28), 3);
  assert.equal(chooseSeparateRowCount([97, 3], 650, 24, 0, 28), 2);
  // Merging frees bands, so rows too short before the merge can stay
  // separate: the 6 % row gets 28.6px once 16 rows share one band.
  assert.equal(
    chooseSeparateRowCount(
      [40, 20, 10, 6, 5, 5, ...Array(14).fill(1)],
      650,
      24,
      0,
      28,
    ),
    4,
  );
  assert.equal(chooseSeparateRowCount([], 650, 24, 0, 28), 0);
});

test("without a band the layout is unchanged", () => {
  const bounds = { x: 0, y: 0, width: 900, height: 600 };
  const input = rows({ a: [5, 4], b: [3], c: [1] });
  const plain = layoutGroupedTreemap(input, bounds, {});
  const zero = layoutGroupedTreemap(input, bounds, { rowBandHeight: 0 });
  assert.deepEqual(zero, plain);
  assert.ok(plain.every((row) => row.band === undefined));
});

// ---------------------------------------------------------------------------
// Band area error per pilot dataset (decision D4: accept <= 2 %). The rows
// follow each pilot chart's grouping, from the committed data of the latest
// year. Error = share of tile area not where the values put it (gaps
// included); "plain" is the same chart without bands, for comparison.

const data = (name) =>
  JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
const latest = (prefix) => {
  const years = fs
    .readdirSync("public/data")
    .map((file) => file.match(new RegExp(`^${prefix}-(\\d{4})\\.json$`))?.[1])
    .filter(Boolean)
    .map(Number);
  return `${prefix}-${Math.max(...years)}.json`;
};
const groupBy = (items, group, value, key = (item, index) => index) => {
  const result = {};
  items.forEach((item, index) => {
    const amount = value(item);
    if (!(amount > 0)) return;
    (result[group(item)] ??= []).push([key(item, index), amount]);
  });
  return Object.entries(result).map(([rowKey, leaves]) => ({
    key: rowKey,
    subgroups: [
      {
        key: `${rowKey}__direct-leaves`,
        leaves: leaves.map(([leafKey, amount]) => ({
          key: `${rowKey}\u001f${leafKey}`,
          value: amount,
        })),
      },
    ],
  }));
};
const entities = data("entities.json");
const grouping = (code) =>
  entities.find((entity) => entity.entity === code)?.system_grouping ??
  "Uncategorized";
const sum = (record) =>
  Object.values(record).reduce(
    (total, value) =>
      total + (typeof value === "number" ? value : sum(value ?? {})),
    0,
  );

const pilots = {
  EntitiesTreemap: () => ({
    rows: groupBy(
      data(latest("entity-spending")),
      (item) => grouping(item.entity),
      (item) => item.amount,
    ),
  }),
  ContributorsTreemap: () => ({
    rows: groupBy(
      Object.entries(data(latest("donors"))),
      ([, item]) =>
        item.record_kind === "calculated_balance"
          ? "unattributed"
          : ["member", "observer", "nonmember"].includes(item.status) ||
              (item.status === "other" && item.category === "Government")
            ? "government"
            : "non-government",
      ([, item]) => sum(item.contributions),
    ).sort(
      (a, b) =>
        ["government", "non-government", "unattributed"].indexOf(a.key) -
        ["government", "non-government", "unattributed"].indexOf(b.key),
    ),
    layout: {
      rowOrder: "input",
      orderedBands: true,
      minBandHeight: 28,
      rowGap: 3,
    },
  }),
  CountryTreemap: () => ({
    rows: groupBy(
      data(latest("country-expenses")),
      (item) => item.region || "Unknown",
      (item) => item.total,
    ),
    layout: { rowOrder: "value-desc", consolidateSmallRows: true },
  }),
  PersonnelTreemap: () => ({
    rows: groupBy(
      data(latest("personnel")).organizations.flatMap((org) =>
        org.sourceOrg === "UN"
          ? org.entities.map((child) => ({ org: org.org, count: child.count }))
          : [{ org: org.org, count: org.total }],
      ),
      (item) => grouping(item.org),
      (item) => item.count,
    ),
    layout: { rowGap: 0, subgroupGap: 0, leafGap: 0 },
  }),
  PooledFundsTreemap: () => {
    const index = data("pooled-funds.json");
    return {
      rows: groupBy(
        Object.entries(data(latest("pooled-funds")).funds),
        ([id, amounts]) =>
          amounts.category ?? index.funds[id]?.category ?? "Not specified",
        ([, amounts]) => amounts.deposits,
      ),
    };
  },
  RegularBudgetContributorsTreemap: () => ({
    rows: groupBy(
      data(latest("regular-budget-contributors")).contributors,
      (item) => item.payment_status,
      (item) => item.assessment_amount,
    ),
    layout: { rowOrder: "input", consolidateSmallRows: false, leafGap: 2 },
    heights: [560, 780],
  }),
  TrustFundContributorsTreemap: () => ({
    rows: groupBy(
      data(latest("trust-fund-contributors")).contributors.flatMap(
        (contributor) => contributor.flows ?? [],
      ),
      (flow) => flow.group,
      (flow) => flow.amount_usd,
    ),
    heights: [560, 780],
  }),
  FunctionsChart: () => {
    const year = data("function-expenses.json").data.at(-1);
    return {
      rows: Object.keys(year.functions)
        .map((fn) => ({
          key: fn,
          subgroups: [
            {
              key: `${fn}__direct-leaves`,
              leaves: Object.entries(year.entities)
                .map(([entity, amounts]) => ({
                  key: `${fn}\u001f${entity}`,
                  value: amounts[fn] ?? 0,
                }))
                .filter((leaf) => leaf.value > 0),
            },
          ],
        }))
        .filter((row) => row.subgroups[0].leaves.length > 0),
    };
  },
  PersonnelMap: () => {
    const byCountry = {};
    for (const station of data(latest("personnel")).dutyStations) {
      const entry = (byCountry[station.iso3] ??= {
        region: station.region,
        count: 0,
      });
      entry.count += station.count;
    }
    return {
      rows: groupBy(
        Object.entries(byCountry),
        ([, item]) => item.region,
        ([, item]) => item.count,
        ([iso3]) => iso3,
      ),
    };
  },
};

const sizes = [
  { label: "desktop", width: 1200 },
  { label: "side panel", width: 600 },
  { label: "mobile", width: 343 },
];

for (const [name, build] of Object.entries(pilots)) {
  test(`band area error for ${name} stays within 2 %`, (t) => {
    const { rows: pilotRows, layout = {}, heights = [650] } = build();
    assert.ok(pilotRows.length > 0, `${name} has rows`);
    for (const height of heights) {
      for (const { label, width } of sizes) {
        const bounds = { x: 0, y: 0, width, height };
        const banded = layoutGroupedTreemap(pilotRows, bounds, {
          ...layout,
          rowBandHeight: BAND,
        });
        const plain = layoutGroupedTreemap(pilotRows, bounds, layout);
        // The band's own error: the same layout without tile gaps.
        const gapless = { rowGap: 0, subgroupGap: 0, leafGap: 0 };
        const error = treemapAreaError(
          layoutGroupedTreemap(pilotRows, bounds, {
            ...layout,
            ...gapless,
            rowBandHeight: BAND,
          }),
        );
        const total = treemapAreaError(banded);
        const merged =
          banded.find((row) => row.key === OTHER_ROWS_KEY)?.memberKeys
            ?.length ?? 0;
        const percent = (value) => `${(value * 100).toFixed(2)} %`;
        t.diagnostic(
          `${label} ${width}x${height}: band error ${percent(error)};` +
            ` with gaps ${percent(total)} (no bands ${percent(treemapAreaError(plain))});` +
            ` ${banded.length} rows, ${merged} merged into Other`,
        );
        assert.ok(error <= 0.02, `${name} ${label}: ${error}`);
        // Bands must not make the existing gap error noticeably worse.
        assert.ok(
          total <= treemapAreaError(plain) + 0.005,
          `${name} ${label}: ${total}`,
        );
        for (const row of banded) {
          assert.ok(inside(row.rect, bounds), `${row.key} inside plot`);
        }
        for (const leaf of tiles(banded)) {
          assert.ok(inside(leaf.rect, bounds), `${leaf.key} inside plot`);
        }
      }
    }
  });
}
