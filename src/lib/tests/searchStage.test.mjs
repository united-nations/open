import assert from "node:assert/strict";
import { test } from "node:test";
const { moduleAt } = await import("./moduleAt.mjs");
const { pageYears, stageForYear } = await moduleAt("src/lib/pageYears.ts");

test("a budget year opens in a stage that has it (F5)", () => {
  const page = pageYears("/secretariat/programme-budget/");
  assert.equal(stageForYear(page, "expenditure", 2025), "expenditure");
  assert.equal(stageForYear(page, "expenditure", 2026), "approved");
  assert.equal(stageForYear(page, "expenditure", 2027), "proposed");
  assert.equal(stageForYear(page, "approved", 2027), "proposed");
  // The reader's stage stays where it has the year.
  assert.equal(stageForYear(page, "proposed", 2025), "proposed");
  const pages = pageYears("/system/organizations");
  assert.equal(stageForYear(pages, "expenditure", 2027), "expenditure");
});
