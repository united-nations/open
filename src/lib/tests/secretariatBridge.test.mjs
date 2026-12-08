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
  near(
    bridge.start.amount + sum(bridge.steps),
    bridge.end.amount,
    0.1,
    "CEB + steps",
  );
  // Round-1 plan check: from Expenditure back to the Accounts.
  near(bridge.end.amount - sum(bridge.steps), 14942, 0.1, "Overview − steps");
  // Parts have two decimals; the total is shown with one.
  near(sum(bridge.start.parts), bridge.start.amount, 0.05, "CEB parts");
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
  }
  const unexplained = bridge.steps.filter((step) => !step.explained);
  assert.deepEqual(
    unexplained.map((step) => step.id),
    ["not-explained"],
  );
});

test("extrabudgetary figures equal the portal data", () => {
  const rows = Object.fromEntries(
    bridge.extrabudgetary.rows.map((row) => [row.label, row.amount]),
  );
  const overview = json("public/data/secretariat-overview-2024.json");
  near(
    sum(overview.records.filter((r) => r.funding_source === "extrabudgetary")) /
      1e6,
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
  const funds = json("public/data/budget-trust-funds-2024.json").nodes.find(
    (node) => node.id === "trust-funds",
  );
  near(funds.amount / 1e6, rows["Trust fund accounts"], 0.05, "trust funds");
  const budget = bridge.extrabudgetary.rows.find(
    (row) => row.label === "Budget report",
  );
  // UNHCR, UNRWA and UN-Women: sections 25, 26, 17.
  const separate = ppb.nodes
    .filter(
      (node) =>
        node.tier === "section" && ["17", "25", "26"].includes(node.code),
    )
    .reduce(
      (total, node) => total + node.metricValues.expenditure.extrabudgetary,
      0,
    );
  near(
    (root.metricValues.expenditure.extrabudgetary - separate) / 1e6,
    budget.exclude,
    0.05,
    "PPB XB, Exclude",
  );
});

test("the unexplained parts and their gross", () => {
  const step = bridge.steps.find((item) => item.id === "not-explained");
  near(sum(step.parts), step.amount, 0.05, "net");
  near(
    step.parts.reduce((total, part) => total + Math.abs(part.amount), 0),
    89.9,
    0.05,
    "gross",
  );
  assert.ok(
    !JSON.stringify(step).match(/rounding/i),
    "the 0.5 is a difference, not rounding",
  );
});

test("no internal or banned words in the visible text", () => {
  const text = JSON.stringify(bridge).replace(
    /"(from|about|url)":"[^"]*"/g,
    "",
  );
  for (const word of [
    /\bARWO\b/,
    /spending/i,
    /workbook/i,
    /\bPlanned\b/,
    /Administered/,
  ])
    assert.doesNotMatch(text, word);
});
