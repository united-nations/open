import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { financingTypePoint } = await moduleAt("src/lib/financingTypeTrend.ts");

test("an absent financing type is a gap, not 0", () => {
  const point = financingTypePoint(2024, { Assessed: 10, Other: 0 });
  assert.deepEqual(point, {
    year: "2024",
    Assessed: 10,
    "Voluntary un-earmarked": null,
    "Voluntary earmarked": null,
    Other: 0,
  });
});

test("negative amounts stay signed", () => {
  assert.equal(financingTypePoint(2020, { Other: -5 }).Other, -5);
});

test("a non-number fails loudly", () => {
  assert.throws(() => financingTypePoint(2020, { Assessed: Number.NaN }));
});

test("every published entity-revenue year maps without a 0 for an absent type", async () => {
  const fs = await import("node:fs");
  const files = fs
    .readdirSync("public/data")
    .filter((name) => /^entity-revenue-\d{4}\.json$/.test(name));
  assert.ok(files.length > 0);
  let gaps = 0;
  for (const name of files) {
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    for (const record of Object.values(data)) {
      if (!record.by_type) continue;
      const point = financingTypePoint(name.slice(15, 19), record.by_type);
      for (const [type, value] of Object.entries(point)) {
        if (type === "year") continue;
        if (!(type in record.by_type)) {
          assert.equal(value, null);
          gaps += 1;
        }
      }
    }
  }
  assert.ok(gaps > 0);
});
