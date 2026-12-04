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

test("a footnote letter proven by a twin row does not block a match", () => {
  // OCHA prints subprogramme 2 twice; the extrabudgetary row carries the
  // footnote marker "a" ("…emergency responsea").
  const entry =
    snapshot.subprogrammes[
      "section-27~office-for-the-coordination-of-humanitarian-affairs~coordination-of-humanitarian-action-and-emergency-responsea"
    ];
  assert.equal(entry.results?.programmeId, "27-sp-2");
  assert(entry.mandates);
});
