import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { reportedFundingAmounts } = await moduleAt(
  "src/lib/secretariatPerimeter.ts",
);

test("a funding source without a cell is not reported, not zero", () => {
  assert.deepEqual(
    reportedFundingAmounts([
      { funding_source: "regular_budget", amount: 5 },
      { funding_source: "regular_budget", amount: 2 },
      { funding_source: "extrabudgetary", amount: 0 },
    ]),
    { regular_budget: 7, other_assessed: null, extrabudgetary: 0 },
  );
  assert.throws(() =>
    reportedFundingAmounts([{ funding_source: "other", amount: 1 }]),
  );
});

test("overview files: absent sources are null in every entity", () => {
  let absent = 0;
  for (const name of fs.readdirSync("public/data")) {
    if (!/^secretariat-overview-\d{4}\.json$/.test(name)) continue;
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    for (const entity of data.entities) {
      const amounts = reportedFundingAmounts(entity.cells);
      for (const [source, amount] of Object.entries(amounts)) {
        const has = entity.cells.some((cell) => cell.funding_source === source);
        assert.equal(amount === null, !has, `${name} ${entity.code}`);
        if (!has) absent += 1;
      }
    }
  }
  assert.ok(absent > 0);
});
