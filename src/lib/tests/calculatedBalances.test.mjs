import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { calculatedBalanceKind } = await moduleAt("src/lib/contributors.ts");

test("every calculated balance in the contributor data has a known kind", () => {
  const files = fs
    .readdirSync("public/data")
    .filter((name) => /^donors-\d{4}\.json$/.test(name));
  assert.ok(files.length > 0, "no donors-*.json files");
  const unknown = [];
  for (const file of files) {
    const donors = JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));
    for (const [name, record] of Object.entries(donors))
      if (
        record.record_kind === "calculated_balance" &&
        calculatedBalanceKind(name) === null
      )
        unknown.push(`${file}: ${name}`);
  }
  // A new kind needs its own text in ContributorSidebar (calculatedBalanceText).
  assert.deepEqual(unknown, []);
});
