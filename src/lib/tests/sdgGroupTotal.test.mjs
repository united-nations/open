import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { sdgGroupTotal } = await moduleAt("src/lib/sdgs.ts");

test("a group without observations is unavailable, a reported 0 is 0", () => {
  assert.equal(sdgGroupTotal(undefined), null);
  assert.equal(sdgGroupTotal({ total: 0, entities: {} }), null);
  assert.equal(sdgGroupTotal({ total: 0, entities: { A: 0 } }), 0);
  assert.equal(sdgGroupTotal({ total: -5, entities: { A: -5 } }), -5);
});

test("Non-SDG is unavailable exactly in the years without x00 rows", () => {
  const manifest = JSON.parse(fs.readFileSync("public/data/manifest.json"));
  for (const year of manifest.sdgExpenses.years) {
    const data = JSON.parse(
      fs.readFileSync(`public/data/sdg-expenses-${year}.json`),
    );
    const total = sdgGroupTotal(data.non_sdg);
    const sourceCodes = Object.keys(data.non_sdg.sourceCodes ?? {});
    assert.equal(total === null, sourceCodes.length === 0, String(year));
    for (const goal of Array.from({ length: 17 }, (_, i) => String(i + 1)))
      assert.notEqual(sdgGroupTotal(data[goal]), null, `${year} ${goal}`);
  }
});
