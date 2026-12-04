import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { checkCebAssessments } = await moduleAt("src/lib/member-state-profile.ts");
const read = (file) => JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));
const ceb = read("ceb-assessments-2025.json");
const donors = read("donors-2025.json");

test("CEB assessments 2025: only the two listed source errors fail", () => {
  const found = checkCebAssessments(ceb, 2025, donors);
  assert.deepEqual([...found.keys()].sort(), [
    "Tuvalu|Peacekeeping Operations",
    "Tuvalu|UNFCCC",
  ]);
});

test("CEB assessments: an unlisted implausible row stops the build", () => {
  const copy = structuredClone(ceb);
  const kenya = copy.contributors.find((row) => row.name === "Kenya");
  kenya.rows[0][2] = kenya.rows[0][1] * 2 + 1;
  assert.throws(() => checkCebAssessments(copy, 2025, donors), /Kenya .* received/);
});

test("CEB assessments: a listed row that passes now stops the build", () => {
  const copy = structuredClone(ceb);
  const tuvalu = copy.contributors.find((row) => row.name === "Tuvalu");
  for (const row of tuvalu.rows) if (row[0] === "Peacekeeping Operations") row[2] = row[1];
  assert.throws(() => checkCebAssessments(copy, 2025, donors), /passes the checks now/);
});
