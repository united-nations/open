import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { categoryYearAvailable, contributorYearAvailable } = await moduleAt(
  "src/lib/revenueCoverage.ts",
);

test("explicit export flags decide category availability", () => {
  assert.equal(categoryYearAvailable("cat:X", { total: null }, []), false);
  assert.equal(
    categoryYearAvailable("cat:X", { total: 0, available: false }, []),
    false,
  );
  assert.equal(
    categoryYearAvailable("cat:X", { total: 0, available: true }, []),
    true,
  );
  assert.throws(() =>
    categoryYearAvailable("cat:X", { total: 0, available: "yes" }, []),
  );
});

test("legacy export: a category without an observed member is unavailable", () => {
  assert.equal(
    categoryYearAvailable("cat:X", { total: 0 }, [
      { total: 0, available: false },
    ]),
    false,
  );
  assert.equal(
    categoryYearAvailable("cat:X", { total: 0 }, [{ total: 0 }]),
    true,
  );
  assert.throws(() => categoryYearAvailable("cat:X", { total: 5 }, []));
});

test("category ids are not treated as always available", () => {
  assert.throws(() => contributorYearAvailable("cat:NGOs", 2015, []));
});

test("published contributor trends plot no zero for an out-of-scheme category-year", () => {
  const data = JSON.parse(
    fs.readFileSync("public/data/contributor-trends.json", "utf8"),
  );
  let gaps = 0;
  let zeros = 0;
  for (const [id, rows] of Object.entries(data.aggregates)) {
    if (!id.startsWith("cat:")) continue;
    const members = Object.values(data.categoryContributors[id.slice(4)] ?? {});
    rows.forEach((row, index) => {
      const available = categoryYearAvailable(
        id,
        row,
        members.map((series) => series[index]),
      );
      if (!available) gaps += 1;
      else if (row.total === 0) zeros += 1;
    });
  }
  // Non-Government 2018-2025, fine categories before 2018, Revenue from
  // activities before 2021: all are gaps, not zeros.
  assert.ok(gaps >= 99, `gaps ${gaps}`);
  assert.equal(zeros, 0);
});
