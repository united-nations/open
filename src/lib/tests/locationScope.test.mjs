import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { organizationScopeLabels, scopedTotalLabel, includedLocationsText } =
  await moduleAt("src/lib/geographicExpenses.ts");
const read = (file) =>
  JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));

test("scope labels come from the rows and must agree within a year", () => {
  const labels = organizationScopeLabels([
    { entityLabels: { A: "A incl. B" } },
    {},
    { entityLabels: { A: "A incl. B" } },
  ]);
  assert.deepEqual(labels, { A: "A incl. B" });
  assert.throws(() =>
    organizationScopeLabels([
      { entityLabels: { A: "A incl. B" } },
      { entityLabels: { A: "A incl. C" } },
    ]),
  );
});

test("a filtered total names the scope of the selected organization", () => {
  const labels = { A: "A incl. B" };
  assert.equal(scopedTotalLabel("Total", ["all"], labels), "Total");
  assert.equal(scopedTotalLabel("Total", ["C"], labels), "Total");
  assert.equal(scopedTotalLabel("Total", ["A"], labels), "Total (A incl. B)");
  assert.equal(
    scopedTotalLabel("Total in selected regions", ["A", "C"], labels, true),
    "Total in selected regions (includes A incl. B)",
  );
  assert.equal(
    includedLocationsText("B", "A", 2019),
    "The CEB location data for 2019 report B within A.",
  );
});

test("location scope labels match the flow data's included organization", () => {
  // The organization sidebar takes the label from country-expenses and the
  // included organization from system-flow-spending: both must agree.
  // The committed export; scripts/prepare-system-flow-data.mjs writes each
  // of its rows unchanged as the gitignored system-flow-spending/<year>.json.
  const flowYears = new Map(
    read("system-flow-spending.json").data.map((row) => [row.year, row]),
  );
  const manifest = read("manifest.json");
  let scoped = 0;
  for (const year of manifest.countryExpenses.years) {
    const labels = organizationScopeLabels(
      read(`country-expenses-${year}.json`),
    );
    assert.deepEqual(
      organizationScopeLabels(read(`geographic-expenses-${year}.json`)),
      labels,
      String(year),
    );
    const row = flowYears.get(year);
    if (!row) throw new Error(`system-flow-spending.json has no ${year}`);
    const flow = row.entities;
    const owners = Object.entries(flow).filter(([, e]) => e.geographyScope);
    assert.deepEqual(
      Object.fromEntries(
        owners.map(([name, e]) => [name, e.geographyScope.label]),
      ),
      labels,
      String(year),
    );
    for (const [owner, e] of owners)
      for (const included of e.geographyScope.includes) {
        assert.equal(flow[included]?.geographyIncludedIn, owner, `${year}`);
        scoped += 1;
      }
  }
  assert.ok(scoped >= 8, "UN-Habitat 2012-2017 and peacekeeping 2018-2019");
});
