import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { budgetBreakdown } = await moduleAt(
  "src/lib/secretariatBudgetBreakdown.ts",
);
const { convertedAmount, cebPerimeterLine, isConvertedAmount } = await moduleAt(
  "src/lib/secretariatPerimeter.ts",
);

const json = (file) =>
  JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));
const crosswalk = json("secretariat-ppb-crosswalk.json");
const ALL = ["regular_budget", "other_assessed", "extrabudgetary"];

test("UNEP 2024: subprogrammes and components add up to the unit total", () => {
  const result = budgetBreakdown(
    crosswalk,
    json("budget-ppb-expenditure-2024.json"),
    2024,
    "UNEP",
    ALL,
  );
  assert.equal(result.kind, "unit");
  assert.equal(result.document, "A/80/6");
  assert.equal(result.sectionCode, "14");
  assert.ok(Math.abs(result.total / 1e6 - 663.2) < 0.1);
  assert.ok(Math.abs(result.notItemized) < 1);
  const labels = result.rows.map((row) => row.label);
  assert.ok(labels.includes("Climate action"));
  assert.ok(labels.includes("Policymaking organs"));
  // Component C is replaced by its seven subprogrammes.
  assert.ok(!labels.includes("Programme of work"));
});

test("OCHA 2024: RB and XB rows of one subprogramme merge", () => {
  const result = budgetBreakdown(
    crosswalk,
    json("budget-ppb-expenditure-2024.json"),
    2024,
    "OCHA",
    ALL,
  );
  assert.equal(result.kind, "unit");
  const coordination = result.rows.filter((row) =>
    row.label.startsWith("Coordination of humanitarian action"),
  );
  assert.equal(coordination.length, 1);
  // The export joins the two printed rows into one node (footnote marker
  // removed, data/ppb-reviewed-footnote-markers.json).
  assert.equal(coordination[0].ids.length, 1);
  assert.ok(Math.abs(coordination[0].amount / 1e6 - 280.5) < 0.1);
});

test("funding filter: only the selected sources count", () => {
  const ppb = json("budget-ppb-expenditure-2024.json");
  const rb = budgetBreakdown(crosswalk, ppb, 2024, "UNEP", ["regular_budget"]);
  assert.ok(Math.abs(rb.total / 1e6 - 20.5) < 0.1);
});

test("shared, peacekeeping and missing entries", () => {
  const ppb = json("budget-ppb-expenditure-2024.json");
  assert.deepEqual(budgetBreakdown(crosswalk, ppb, 2024, "UNAMA", ALL), {
    kind: "shared",
    sectionCode: "3",
    sectionLabel: "Political affairs",
  });
  assert.deepEqual(budgetBreakdown(crosswalk, ppb, 2024, "MINUSCA", ALL), {
    kind: "none",
    reason: "peacekeeping",
  });
  assert.deepEqual(budgetBreakdown(crosswalk, ppb, 2018, "UNEP", ALL), {
    kind: "unavailable",
  });
});

test("every 1:1 unit, every year: the rows never exceed the unit", () => {
  for (const [year, block] of Object.entries(crosswalk.years)) {
    const ppb = json(block.ppbFile);
    for (const [code, entry] of Object.entries(block.entities)) {
      if (entry.match !== "unit") continue;
      const result = budgetBreakdown(crosswalk, ppb, Number(year), code, ALL);
      const rowSum = result.rows.reduce((sum, row) => sum + row.amount, 0);
      assert.ok(
        Math.abs(result.total - rowSum - result.notItemized) < 0.01,
        `${year} ${code}`,
      );
    }
  }
});

test("perimeter line and ITC budget estimate", () => {
  assert.match(cebPerimeterLine("UNEP"), /separate organization/);
  assert.match(cebPerimeterLine("MICT"), /separate organization/);
  assert.equal(cebPerimeterLine("OCHA"), undefined);
  const records = json("secretariat-overview-2024.json").records;
  const estimate = convertedAmount(records, "ITC");
  // CHF 102,991.9 thousand at 0.8758, the rate A/80/6 applies to 2024 expenditure.
  assert.ok(Math.abs(estimate.amount / 1e6 - 117.6) < 0.1);
  assert.equal(estimate.reference, "A/80/6 (Sect. 13), table 13.4");
  assert.equal(convertedAmount(records, "UNEP"), null);
  // The expenditure edition for a year is not an estimate.
  assert.equal(
    isConvertedAmount({
      code: "ITC",
      funding_source: "extrabudgetary",
      amount: 1,
      year: 2024,
      reference: "A/80/6",
    }),
    false,
  );
  // An explicit export label wins.
  assert.equal(
    isConvertedAmount({
      code: "ITC",
      funding_source: "extrabudgetary",
      amount: 1,
      amountBasis: "converted_expenditure",
    }),
    true,
  );
});

test("peacekeeping year labels and the year key", async () => {
  const { fiscalYearFromEnd } = await moduleAt("src/lib/fiscalYears.ts");
  assert.equal(fiscalYearFromEnd(2024).label, "2023/24");
  assert.equal(fiscalYearFromEnd(2000).label, "1999/00");
  const { linkWithYear } = await moduleAt("src/lib/yearParam.ts");
  assert.equal(
    linkWithYear(
      "/secretariat/programme-budget/",
      "?view=editorial&year=2023",
      2024,
      "#regular-budget=a%7Eb",
    ),
    "/secretariat/programme-budget/?view=editorial&year=2024#regular-budget=a%7Eb",
  );
});

test("2021: components with the same letter stay separate rows", async () => {
  const { sameRowLabel } = await moduleAt(
    "src/lib/secretariatBudgetBreakdown.ts",
  );
  assert.equal(
    sameRowLabel(
      "Executive direction and managementa",
      "Executive direction and management",
    ),
    true,
  );
  assert.equal(
    sameRowLabel(
      "Executive management and direction",
      "Executive direction and management",
    ),
    true,
  );
  assert.equal(
    sameRowLabel("Programme of work", "Executive direction and management"),
    false,
  );
  const ppb = json("budget-ppb-expenditure-2021.json");
  for (const [code, other] of [
    ["DSS", "Programme of work"],
    ["OIOS", "Programme of work"],
    ["UNODC", "Policymaking organs"],
  ]) {
    const result = budgetBreakdown(crosswalk, ppb, 2021, code, ALL);
    assert.equal(result.kind, "unit", code);
    const labels = result.rows.map((row) => row.label);
    assert.ok(labels.includes("Executive direction and management"), code);
    assert.ok(labels.includes(other), `${code}: ${labels.join("; ")}`);
  }
});
