import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { vintageRows, vintageColors } = await moduleAt(
  "src/lib/regularBudgetVintage.ts",
);
const data = JSON.parse(
  fs.readFileSync("public/data/regular-budget-vintage-estimate.json", "utf8"),
);

test("the estimate is labelled and covers 2018-2026", () => {
  assert.equal(data.meta.estimate, true);
  assert.deepEqual(
    data.snapshots.map((row) => row.year),
    [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
  );
});

test("all-state rows equal the published totals", () => {
  for (const row of vintageRows(data)) {
    const source = JSON.parse(
      fs.readFileSync(
        `public/data/regular-budget-outstanding-${row.year}.json`,
        "utf8",
      ),
    );
    const sum = Object.values(row.byVintage).reduce((a, b) => a + b, 0);
    assert.equal(sum, source.meta.total_outstanding);
    assert.equal(row.total, source.meta.total_outstanding);
  }
});

test("rows for named states sum their balances and settlements", () => {
  const everyone = data.contributors.map((row) => row.name);
  const all = vintageRows(data);
  const named = vintageRows(data, everyone);
  assert.deepEqual(named, all);
  assert.throws(() => vintageRows(data, ["No such state"]));
  const one = vintageRows(data, ["Andorra"]);
  assert.equal(one[0].settled, null);
  assert.ok(one.slice(1).every((row) => row.settled > 0));
});

test("vintage colours are distinct", () => {
  const colors = vintageColors(data.meta.vintages);
  assert.equal(new Set(Object.values(colors)).size, data.meta.vintages.length);
});
