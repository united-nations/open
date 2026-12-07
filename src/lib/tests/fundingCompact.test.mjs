import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";
const data = JSON.parse(fs.readFileSync("public/data/funding-compact.json", "utf8"));
const byId = (id) => data.indicators.find((indicator) => indicator.id === id);
const { formatCompactValue, compactComparison } = await moduleAt("src/lib/fundingCompact.ts");

test("published values retain their units, dates, source editions and missing years", () => {
  assert.equal(new Set(data.indicators.map((indicator) => indicator.id)).size, data.indicators.length);
  for (const indicator of data.indicators) {
    assert.ok(data.pillars.some((pillar) => pillar.id === indicator.pillar));
    assert.ok(data.sources[indicator.baseline.source]);
    assert.ok(data.sources[indicator.latest.source]);
    assert.ok([2025, 2027, 2028].includes(indicator.target.year));
    const years = indicator.observations.map((observation) => observation.year);
    assert.deepEqual([...years].sort(), years);
    assert.equal(new Set(years).size, years.length, indicator.id);
    for (const observation of indicator.observations) {
      assert.ok(Number.isInteger(observation.year));
      assert.ok(Number.isFinite(observation.value));
      assert.ok(data.sources[observation.source], indicator.id);
    }
    assert.deepEqual(indicator.observations.at(-1), indicator.latest);
    assert.ok(!indicator.source.includes("DESA"));
  }
  assert.deepEqual(byId("core-share").observations.map(({ year, value }) => [year, value]), [[2022, 11.8], [2023, 13], [2024, 11.6]]);
  assert.equal(byId("country-team-configuration").baseline.year, null);
  assert.equal(byId("country-owned-frameworks").baseline.year, null);
  assert.equal(byId("shared-services").observations.some(({ year }) => year === 2024), false);
});

test("source revisions cannot become spurious annual trends", () => {
  assert.deepEqual(byId("levy-compliance").observations.map(({ year, value }) => [year, value]), [[2022, 54], [2024, 41]]);
  assert.deepEqual(byId("country-pooled-funds").observations.map(({ year, value }) => [year, value]), [[2023, 325], [2024, 220]]);
  assert.ok(byId("levy-compliance").notes.join(" ").includes("52%"));
  assert.ok(byId("country-pooled-funds").notes.join(" ").includes("$193m"));
});

test("different growth comparators are preserved without plotting them as one series", () => {
  const growth = byId("core-growth");
  assert.equal(growth.baseline.value, -7.7);
  assert.equal(growth.baseline.label, "2022 versus 2021");
  assert.deepEqual(growth.observations.map(({ year, value }) => [year, value]), [[2023, -25.7], [2024, -19.5]]);
  assert.equal(compactComparison(growth), "Growth relative to 2022");
});

test("comparisons respect decreasing targets, negative values and differing scopes", () => {
  assert.equal(formatCompactValue(-19.5, "percent"), "-19.5%");
  assert.equal(formatCompactValue(981.1, "usdMillion"), "$981.1m");
  assert.equal(compactComparison(byId("core-share")), "Down 0.2 percentage points from baseline");
  assert.equal(compactComparison(byId("efficiency-gains")), "Target level reached");
  assert.equal(compactComparison(byId("rc-funding-gap")), "Down $18.3m from baseline");
  assert.equal(byId("rc-funding-gap").target.year, 2025);
  assert.equal(compactComparison(byId("rc-performance-input")), "Baseline set in 2025");
  assert.equal(compactComparison({ ...byId("rc-funding-gap"), latest: { ...byId("rc-funding-gap").latest, value: 0 } }), "Target level reached");
  assert.ok(byId("peacebuilding-fund").notes.join(" ").includes("assessed"));
});
