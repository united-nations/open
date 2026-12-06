// The overview → programme-budget crosswalk covers every overview entity.
// (python/tests/test_secretariat_ppb_crosswalk.py also checks that the file
// is current and that the script stops on an unmapped entity.)
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const DATA = "public/data";
const json = (file) => JSON.parse(fs.readFileSync(`${DATA}/${file}`, "utf8"));
const crosswalk = json("secretariat-ppb-crosswalk.json");

test("every overview entity with a same-year budget file has a crosswalk entry", () => {
  for (const file of fs.readdirSync(DATA)) {
    const year = file.match(/^secretariat-overview-(\d{4})\.json$/)?.[1];
    if (!year || !fs.existsSync(`${DATA}/budget-ppb-expenditure-${year}.json`))
      continue;
    const entries = crosswalk.years[year]?.entities;
    assert.ok(
      entries,
      `${year}: no crosswalk year; run python/32-build_secretariat_ppb_crosswalk.py`,
    );
    const missing = json(file)
      .entities.map((entity) => entity.code)
      .filter((code) => !entries[code]);
    assert.deepEqual(
      missing,
      [],
      `${year}: unmapped entities; run python/32-build_secretariat_ppb_crosswalk.py`,
    );
  }
});

test("matched units exist, and a one-to-one unit is used once", () => {
  for (const [year, block] of Object.entries(crosswalk.years)) {
    const units = new Set(
      json(block.ppbFile)
        .nodes.filter((n) => n.tier === "budget_unit")
        .map((n) => n.id),
    );
    const seen = new Set();
    for (const [code, entry] of Object.entries(block.entities)) {
      if (entry.match === "none") {
        assert.ok(crosswalk.meta.reasons[entry.reason], `${year} ${code}`);
        continue;
      }
      assert.ok(units.has(entry.unit), `${year} ${code}: ${entry.unit}`);
      if (entry.match !== "unit") continue;
      assert.ok(!seen.has(entry.unit), `${year} ${code}: unit used twice`);
      seen.add(entry.unit);
    }
  }
});
