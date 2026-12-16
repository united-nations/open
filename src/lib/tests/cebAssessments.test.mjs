import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  assessmentsForDisplay,
  assessmentCoverageNotes,
  assessmentOrganizationGroups,
  assessmentTotals,
  sumAssessments,
  systemAssessmentTrendPoint,
  unknownCurrentAssessments,
} = await moduleAt("src/lib/cebAssessments.ts");

test("excludes IRMCT in both years and ICAO only in 2024 without altering source observations", () => {
  const contributors = [
    {
      id: "C01:X",
      name: "X",
      aliases: [],
      rows: [
        ["IRMCT", 300, 0, 0],
        ["ICAO", 200, null, null],
        ["Another organization", 400, 0, 25],
      ],
    },
    {
      id: "C01:Y",
      name: "Y",
      aliases: [],
      rows: [["IRMCT", 100, null, null]],
    },
  ];
  for (const year of [2024, 2025]) {
    const input = { year, contributors };
    const original = structuredClone(input);
    const displayed = assessmentsForDisplay(input);
    assert.deepEqual(displayed.contributors, [
      {
        ...contributors[0],
        rows:
          year === 2024
            ? [["Another organization", 400, 0, 25]]
            : [
                ["ICAO", 200, null, null],
                ["Another organization", 400, 0, 25],
              ],
      },
    ]);
    assert.deepEqual(input, original);
  }
});

test("every manifest year is shown, without IRMCT and ICAO 2024", () => {
  // Owner decision (December 2026): earlier years are not filtered out.
  // CEB's file of 18 November 2026 drops ITC 2024 and UN Women 2025.
  const counts = { 2020: 26, 2021: 29, 2022: 29, 2023: 29, 2024: 27, 2025: 27 };
  const manifest = JSON.parse(
    fs.readFileSync("public/data/manifest.json", "utf8"),
  );
  assert.deepEqual(
    manifest.cebAssessments.years,
    Object.keys(counts).map(Number),
  );
  for (const [year, count] of Object.entries(counts)) {
    const source = JSON.parse(
      fs.readFileSync(`public/data/ceb-assessments-${year}.json`, "utf8"),
    );
    const displayed = assessmentsForDisplay(source);
    const groups = assessmentOrganizationGroups(displayed.contributors);
    assert.equal(groups.length, count, year);
    assert.ok(groups.every(({ id }) => id !== "IRMCT"));
    assert.equal(
      groups.some(({ id }) => id === "ICAO"),
      year !== "2024",
    );
    // 2024 and 2025 have no blank same-year payments after the exclusions;
    // earlier years have some (shown as unknown, not zero).
    const unknown = assessmentTotals(displayed.contributors).unknownCurrent;
    if (year >= "2024") assert.equal(unknown, 0, year);
    else if (year !== "2020") assert.ok(unknown > 0, year);
  }
});

test("preserves partial totals, reported zeroes, and signed adjustments", () => {
  assert.deepEqual(
    sumAssessments([
      ["A", 100, 0, null],
      ["B", null, null, -5],
    ]),
    {
      assessed: { value: 100, partial: true },
      current: { value: 0, partial: true },
      prior: { value: -5, partial: true },
    },
  );
});

test("reserves unknown assessment amounts without treating reported zeroes as unknown", () => {
  const rows = [
    ["A", 100, 40, 0],
    ["A", 50, null, 0],
    ["B", 25, 0, 0],
  ];
  assert.equal(unknownCurrentAssessments(rows), 50);
});

test("retains payments without assessed amounts and reports missing fields", () => {
  const rows = [
    ["A", null, 400, 500],
    ["B", 100, null, 8],
    ["C", 0, 0, 2],
    ["C", null, null, null],
  ];
  assert.deepEqual(assessmentTotals([{ rows }]), {
    assessed: { value: 100, partial: true },
    current: { value: 400, partial: true },
    prior: { value: 510, partial: true },
    unknownCurrent: 100,
    paidWithinAssessment: 0,
  });
  assert.deepEqual(assessmentCoverageNotes(2030, rows), [
    "2030 — assessments unavailable: A.",
    "2030 — partial assessments: C.",
    "2030 — same-year payments unavailable: B.",
    "2030 — partial same-year payments: C.",
    "2030 — partial earlier-year payments: C.",
  ]);
});

test("system trends sum reported receipts without offsetting one contributor's unknown amount with another's payments", () => {
  const point = systemAssessmentTrendPoint({
    year: 2030,
    contributors: [
      {
        name: "One",
        rows: [
          ["A", 100, null, 10],
          ["B", null, 300, 400],
        ],
      },
      { name: "Two", rows: [["A", 100, 250, 20]] },
    ],
  });
  assert.deepEqual(point, {
    year: 2030,
    assessed: { value: 200, partial: true },
    current: { value: 550, partial: true },
    prior: { value: 430, partial: false },
    unknownCurrent: 100,
    notes: [
      "2030 — assessments unavailable: B.",
      "2030 — partial same-year payments: A.",
    ],
  });
});

test("organization grouping preserves contributor identities, exclusions and unknown payments", () => {
  const contributors = [
    {
      id: "One",
      name: "Member",
      aliases: [],
      rows: [
        ["A", 100, null, 10],
        ["B", null, 300, 400],
      ],
    },
    {
      id: "Two",
      name: "Member",
      aliases: [],
      rows: [
        ["A", 100, 250, 20],
        ["B", 50, 20, 0],
      ],
    },
  ];
  const groups = assessmentOrganizationGroups(contributors);
  assert.deepEqual(
    groups.map(({ name }) => name),
    ["A", "B"],
  );
  assert.deepEqual(
    groups[0].contributors.map(({ id }) => id),
    ["One", "Two"],
  );
  assert.deepEqual(assessmentTotals(groups[0].contributors), {
    assessed: { value: 200, partial: false },
    current: { value: 250, partial: true },
    prior: { value: 30, partial: false },
    unknownCurrent: 100,
    paidWithinAssessment: 100,
  });
  assert.deepEqual(assessmentTotals(groups[1].contributors), {
    assessed: { value: 50, partial: true },
    current: { value: 320, partial: false },
    prior: { value: 400, partial: false },
    unknownCurrent: 0,
    paidWithinAssessment: 20,
  });
});
