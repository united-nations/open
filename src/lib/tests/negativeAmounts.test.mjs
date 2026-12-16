import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { negativeAmounts } = await moduleAt("src/lib/negativeAmounts.ts");
const { contributorCategoryViews, getTotalContributions } = await moduleAt(
  "src/lib/contributors.ts",
);

test("negative rows: sorted, summed, non-numbers fail", () => {
  const result = negativeAmounts(
    [
      { n: "a", v: 5 },
      { n: "b", v: -2 },
      { n: "c", v: -7 },
      { n: "d", v: 0 },
    ],
    (item) => item.v,
    (item) => item.n,
  );
  assert.deepEqual(
    result.rows.map((row) => row.label),
    ["c", "b"],
  );
  assert.equal(result.total, -9);
  assert.throws(() =>
    negativeAmounts(
      [{ v: Number.NaN }],
      (item) => item.v,
      () => "x",
    ),
  );
});

test("2025 contributors: drawn tiles plus listed negatives equal the headline", () => {
  const data = JSON.parse(
    fs.readFileSync("public/data/donors-2025.json", "utf8"),
  );
  const contributors = Object.entries(data)
    .map(([name, info]) => ({ ...info, name }))
    .flatMap(contributorCategoryViews);
  const totals = contributors.map((item) =>
    getTotalContributions(item.contributions),
  );
  const headline = totals.reduce((sum, value) => sum + value, 0);
  const drawn = totals
    .filter((value) => value > 0)
    .reduce((sum, value) => sum + value, 0);
  const negatives = negativeAmounts(
    contributors,
    (item) => getTotalContributions(item.contributions),
    (item) => item.name,
  );
  assert.ok(Math.abs(drawn + negatives.total - headline) < 1);
  assert.ok(
    Math.abs(negatives.total / 1e6 + 276) < 5,
    `negatives ${negatives.total / 1e6}M`,
  );
});
