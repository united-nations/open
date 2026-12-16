import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { peacekeepingAccountItems } = await moduleAt(
  "src/lib/peacekeepingBudgetRows.ts",
);
const { COST_CLASS_LABELS } = await moduleAt("src/lib/budgetGroupings.ts");

test("UNMISS 2023/24 approved: items shown, rows add up to the published total", () => {
  const data = JSON.parse(
    fs.readFileSync("public/data/budget-pko-approved-2023.json", "utf8"),
  );
  const account = data.peacekeepingSupplement.accounts.find(
    (row) => row.code === "UNMISS",
  );
  const items = peacekeepingAccountItems(data, account, COST_CLASS_LABELS);
  assert.equal(items.size, 3);
  const breakdown = account.breakdown.reduce((sum, row) => sum + row.amount, 0);
  assert.equal(breakdown, account.amount);
  assert.ok(
    account.breakdown.some(
      (row) =>
        row.label === "Additional commitment authority" &&
        !items.has(row.label),
    ),
  );
});

test("every account of every peacekeeping file: items add up to their class", () => {
  for (const name of fs.readdirSync("public/data")) {
    if (!/^budget-pko-.*\.json$/.test(name)) continue;
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    for (const account of data.peacekeepingSupplement?.accounts ?? [])
      peacekeepingAccountItems(data, account, COST_CLASS_LABELS);
  }
});

test("stage source: 2026/27 approved cites A/C.5/80/20", async () => {
  const { peacekeepingSourceSymbols } = await moduleAt(
    "src/lib/peacekeepingBudgetRows.ts",
  );
  const data = JSON.parse(
    fs.readFileSync("public/data/budget-pko-approved-2026.json", "utf8"),
  );
  assert.ok(peacekeepingSourceSymbols(data).includes("A/C.5/80/20"));
  const older = JSON.parse(
    fs.readFileSync("public/data/budget-pko-approved-2024.json", "utf8"),
  );
  assert.ok(!peacekeepingSourceSymbols(older).includes("A/C.5/80/20"));
});
