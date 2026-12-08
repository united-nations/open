// Ported from origin/redesign/versions 5ed4f3f.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import {
  checkCebAssessments,
  checkLatestCebAssessments,
} from "../../../scripts/ceb-assessment-checks.mjs";

const read = (file) =>
  JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));
const ceb = read("ceb-assessments-2025.json");
const donors = read("donors-2025.json");
const members = JSON.parse(
  fs.readFileSync("src/lib/search/member-states.json", "utf8"),
).memberStates.map((state) => state.name);

test("CEB assessments 2025: only the two listed Tuvalu source errors fail", () => {
  const found = checkCebAssessments(ceb, 2025, donors, members);
  assert.deepEqual([...found.keys()].sort(), [
    "Tuvalu|Peacekeeping Operations",
    "Tuvalu|UNFCCC",
  ]);
  assert.equal(checkLatestCebAssessments().year, 2025);
});

test("CEB assessments: an unlisted implausible row stops the build", () => {
  const copy = structuredClone(ceb);
  const kenya = copy.contributors.find((row) => row.name === "Kenya");
  kenya.rows[0][2] = kenya.rows[0][1] * 2 + 1;
  assert.throws(
    () => checkCebAssessments(copy, 2025, donors, members),
    /Kenya .* received/,
  );
});

test("CEB assessments: a listed row that passes now stops the build", () => {
  const copy = structuredClone(ceb);
  const tuvalu = copy.contributors.find((row) => row.name === "Tuvalu");
  for (const row of tuvalu.rows)
    if (row[0] === "Peacekeeping Operations") row[2] = row[1];
  assert.throws(
    () => checkCebAssessments(copy, 2025, donors, members),
    /passes the checks now/,
  );
});

test("CEB assessments: a changed workbook needs a new review", () => {
  assert.throws(
    () =>
      checkCebAssessments({ ...ceb, sha256: "changed" }, 2025, donors, members),
    /workbook changed/,
  );
});

test("the sidebar notes name only the listed rows of the shown contributors", async () => {
  const { moduleAt } = await import("./moduleAt.mjs");
  const { assessmentSourceErrors } = await moduleAt(
    "src/lib/cebAssessments.ts",
  );
  const tuvalu = ceb.contributors.find((row) => row.name === "Tuvalu");
  const kenya = ceb.contributors.find((row) => row.name === "Kenya");
  const errors = assessmentSourceErrors(2025, [tuvalu, kenya]);
  assert.deepEqual(errors.map((error) => error.code).sort(), [
    "Peacekeeping Operations",
    "UNFCCC",
  ]);
  assert.match(errors[0].note, /row \d+/);
  assert.deepEqual(assessmentSourceErrors(2025, [kenya]), []);
  assert.deepEqual(assessmentSourceErrors(2024, [tuvalu]), []);
});
