import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { yearsWithData, isIsolatedPoint, trendTotalLabel } = await moduleAt(
  "src/components/charts/trendCoverage.ts",
);

test("years with data count 0 and skip null, missing and NaN", () => {
  const rows = [
    { year: "2020", a: null, b: null },
    { year: "2021", a: 0 },
    { year: "2022", a: Number.NaN, b: 5 },
    { year: "2023" },
  ];
  assert.deepEqual(yearsWithData(rows, ["a", "b"]), ["2021", "2022"]);
  assert.deepEqual(yearsWithData(rows, ["a"]), ["2021"]);
});

test("isolated points have no reported neighbour", () => {
  const rows = [
    { a: 1 },
    { a: null },
    { a: 2 },
    { a: null },
    { a: 3 },
    { a: 0 },
  ];
  assert.equal(isIsolatedPoint(rows, 0, "a"), true);
  assert.equal(isIsolatedPoint(rows, 1, "a"), false);
  assert.equal(isIsolatedPoint(rows, 2, "a"), true);
  assert.equal(isIsolatedPoint(rows, 4, "a"), false);
  assert.equal(isIsolatedPoint([{ a: 7 }], 0, "a"), true);
});

test("total labels state what the sum covers", () => {
  assert.equal(trendTotalLabel({}), "Total");
  assert.equal(trendTotalLabel({ net: true }), "Net total");
  assert.equal(trendTotalLabel({ selected: true }), "Selected total");
  assert.equal(
    trendTotalLabel({ selected: true, net: true, partial: true }),
    "Selected net total (reported series only)",
  );
  assert.equal(trendTotalLabel({ share: true }), "Total amount");
  assert.equal(
    trendTotalLabel({ unconsolidated: true, net: true }),
    "Net sum (not consolidated)",
  );
});
