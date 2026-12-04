import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const snapshot = read("src/data/sister-organizations.json");
const trends = read("public/data/entity-trends.json");
const entities = read("public/data/entities.json");

test("the sister-site snapshot covers exactly the organizations of the trends file", () => {
  assert.deepEqual(
    Object.keys(snapshot.organizations).sort(),
    Object.keys(trends.entities).sort(),
  );
  const values = Object.values(snapshot.organizations);
  assert.equal(
    snapshot.summary.onResults,
    values.filter((v) => v.results).length,
  );
  assert.equal(
    snapshot.summary.onMandates,
    values.filter((v) => v.mandates).length,
  );
});

test("every organization has a UN System Chart group of the Results order", () => {
  const groups = new Set([
    "UN Secretariat",
    "Funds and Programmes",
    "Research and Training",
    "Specialized Agencies",
    "Related Organizations",
    "Other Entities",
  ]);
  for (const code of Object.keys(trends.entities)) {
    const row = entities.find((entity) => entity.entity === code);
    assert(
      row && groups.has(row.system_grouping),
      `${code} has no known group`,
    );
  }
});
