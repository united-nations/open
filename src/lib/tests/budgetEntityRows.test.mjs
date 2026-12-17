import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { entityRowsBelow, unitCaption } = await moduleAt(
  "src/lib/budgetGroupings.ts",
);
const { RESIDUAL_TOLERANCE } = await moduleAt("src/lib/budgetResidual.ts");

const ppbFiles = fs
  .readdirSync("public/data")
  .filter((name) => /^budget-ppb-.*\d{4}\.json$/.test(name));

function load(name) {
  const { nodes } = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
  const childrenOf = {};
  for (const node of nodes)
    if (node.parentId) (childrenOf[node.parentId] ??= []).push(node);
  const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));
  const units = nodes.filter(
    (node) => node.tier === "budget_unit" && node.amount > 0,
  );
  return { childrenOf, byId, units };
}

const stepAmount = (step) =>
  "row" in step
    ? step.row.amount
    : step.remainderOf.amount -
      step.rows.reduce((sum, row) => sum + row.amount, 0);

test("special political missions are drawn as their missions", () => {
  const { childrenOf, units } = load("budget-ppb-approved-2026.json");
  const missions = units.find((unit) => unit.kind === "programme");
  assert.equal(missions.label, "Special political missions");
  const steps = entityRowsBelow(missions, childrenOf);
  assert.ok(steps);
  const named = steps.filter((step) => "row" in step && step.row.entity);
  assert.ok(named.length > 30);
  assert.ok(named.some((step) => step.row.entity.acronym === "UNAMA"));
  const total = steps.reduce((sum, step) => sum + stepAmount(step), 0);
  assert.ok(Math.abs(total - missions.amount) <= RESIDUAL_TOLERANCE);
});

test("expanded units keep their printed total in every edition", () => {
  for (const name of ppbFiles) {
    const { childrenOf, units } = load(name);
    for (const unit of units) {
      const steps = entityRowsBelow(unit, childrenOf);
      if (!steps) continue;
      assert.equal(unit.entity, undefined, `${name}: ${unit.label}`);
      const total = steps.reduce((sum, step) => sum + stepAmount(step), 0);
      assert.ok(
        Math.abs(total - unit.amount) <= RESIDUAL_TOLERANCE * steps.length,
        `${name}: ${unit.label} draws ${total}, prints ${unit.amount}`,
      );
    }
  }
});

test("tiles without an entity show the section, never a generated wrapper label", () => {
  const generated =
    /^Section (programme|special-purpose|-wide) allocations$|^Section-wide allocations$/;
  for (const name of ppbFiles) {
    const { byId, units } = load(name);
    for (const unit of units) {
      if (unit.entity) continue;
      const section = byId[unit.parentId];
      const caption = unitCaption(unit, section);
      assert.doesNotMatch(caption, generated, `${name}: ${unit.label}`);
    }
  }
});

const { withPrintedLabels } = await moduleAt("src/lib/budgetLabels.ts");

test("no generated budget-unit label reaches a reader", () => {
  const generated = /^Section(-wide| programme| special-purpose)/;
  for (const name of ppbFiles) {
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    const { nodes } = withPrintedLabels(data);
    const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));
    for (const node of nodes) {
      assert.doesNotMatch(node.label, generated, `${name}: ${node.id}`);
      if (node.tier === "budget_unit" && !node.entity && byId[node.parentId])
        assert.ok(node.label.length > 0, `${name}: ${node.id}`);
    }
  }
});
