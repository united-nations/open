import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const snapshot = read("src/data/sister-programmes-2027.json");
const budget = read("public/data/budget-ppb-expenditure-2025.json");

test("the sister-site snapshot matches the budget file it was made from", () => {
  assert.equal(snapshot.edition, budget.meta.edition);
  const ids = new Set(budget.nodes.map((node) => node.id));
  for (const id of [
    ...Object.keys(snapshot.offices),
    ...Object.keys(snapshot.subprogrammes),
  ])
    assert(ids.has(id), `Unknown budget node ${id}`);
});

test("sister-site links are complete and exact", () => {
  for (const entry of Object.values(snapshot.subprogrammes)) {
    if (entry.results)
      assert.match(
        entry.results.programmeId,
        /^\d+[a-z]?-sp-\d+(-[a-z0-9-]+)?$/i,
      );
    if (entry.mandates) {
      const params = new URLSearchParams(entry.mandates.query);
      assert(params.get("section") && params.get("subprogramme"));
      assert(Number.isInteger(entry.mandates.count));
    }
  }
  const values = Object.values(snapshot.subprogrammes);
  assert.equal(
    snapshot.summary.subprogrammesWithResults,
    values.filter((entry) => entry.results).length,
  );
});
