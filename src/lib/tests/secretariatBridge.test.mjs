// The 2024 bridge from the CEB Accounts to the Secretariat overview total
// (data/secretariat-ceb-bridge-2024.json, shown by SecretariatFigureBridge).
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const bridge = json("data/secretariat-ceb-bridge-2024.json");
const sum = (items) => items.reduce((total, item) => total + item.amount, 0);
const near = (actual, expected, tolerance, message) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}: ${actual} is not ${expected} ±${tolerance}`,
  );

test("the steps lead from the Accounts to Expenditure, both ways", () => {
  near(bridge.start.amount + sum(bridge.steps), bridge.end.amount, 0.1, "CEB + steps");
  // Round-1 plan check: from Expenditure back to the Accounts.
  near(bridge.end.amount - sum(bridge.steps), 14942, 0.1, "Overview − steps");
  // Each part is rounded on its own.
  near(sum(bridge.start.parts), bridge.start.amount, 0.11, "CEB parts");
});

test("the end points equal the portal data", () => {
  const ceb = json("public/data/entity-spending-2024.json").filter((row) =>
    ["UN Secretariat", "Peacekeeping Operations"].includes(row.entity),
  );
  assert.equal(ceb.length, 2);
  near(sum(ceb) / 1e6, bridge.start.amount, 0.05, "CEB 2024");
  const overview = json("public/data/secretariat-overview-2024.json");
  near(overview.meta.total / 1e6, bridge.end.amount, 0.05, "overview 2024");
});

test("every step cites a source; only the remainder is unexplained", () => {
  for (const step of bridge.steps) {
    assert.ok(step.sources.length > 0, step.id);
    for (const source of step.sources) assert.match(source.url, /^https:\/\//);
    if (step.parts) near(sum(step.parts), step.amount, 0.05, `${step.id} parts`);
  }
  const unexplained = bridge.steps.filter((step) => !step.explained);
  assert.deepEqual(unexplained.map((step) => step.id), ["not-explained"]);
});

test("extrabudgetary figures equal the portal data", () => {
  const rows = Object.fromEntries(
    bridge.extrabudgetary.rows.map((row) => [row.label, row.amount]),
  );
  const overview = json("public/data/secretariat-overview-2024.json");
  near(
    sum(overview.records.filter((r) => r.funding_source === "extrabudgetary")) / 1e6,
    rows.Expenditure,
    0.05,
    "overview XB",
  );
  const ppb = json("public/data/budget-ppb-expenditure-2024.json");
  const root = ppb.nodes.find((node) => node.parentId === null);
  near(
    root.metricValues.expenditure.extrabudgetary / 1e6,
    rows["Budget report"],
    0.05,
    "PPB XB",
  );
});

test("no internal or banned words in the visible text", () => {
  const text = JSON.stringify(bridge).replace(/"(from|about|url)":"[^"]*"/g, "");
  for (const word of [/\bARWO\b/, /spending/i, /workbook/i, /\bPlanned\b/, /Administered/])
    assert.doesNotMatch(text, word);
});
