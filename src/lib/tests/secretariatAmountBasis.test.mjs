import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { recordMeasure, recordsMeasure, peacekeepingPeriod } = await moduleAt(
  "src/lib/secretariatAmountBasis.ts",
);

test("amount basis: explicit field, legacy 2025 rule, unknown fails", () => {
  assert.equal(
    recordMeasure({
      funding_source: "other_assessed",
      amountBasis: "approved_budget",
    }),
    "approved budget",
  );
  assert.equal(
    recordMeasure({
      year: 2025,
      funding_source: "other_assessed",
      amountBasis: "performance_report_expenditure",
    }),
    "expenditure",
  );
  assert.equal(
    recordMeasure({ year: 2025, funding_source: "other_assessed" }),
    "approved budget",
  );
  assert.equal(
    recordMeasure({ year: 2023, funding_source: "other_assessed" }),
    "expenditure",
  );
  assert.throws(() =>
    recordMeasure({ funding_source: "other_assessed", amountBasis: "guess" }),
  );
  assert.equal(
    recordsMeasure([
      { year: 2025, funding_source: "other_assessed" },
      { year: 2025, funding_source: "extrabudgetary" },
    ]),
    "approved budget and expenditure",
  );
});

test("peacekeeping period: 2025 is July 2024 to June 2025; 2023 is 2022/23", () => {
  assert.equal(
    peacekeepingPeriod(2025, []),
    "2024/25 (July 2024 to June 2025)",
  );
  assert.equal(
    peacekeepingPeriod(2023, [
      { funding_source: "other_assessed", financial_year: "2022/23" },
    ]),
    "2022/23 (July 2022 to June 2023)",
  );
  assert.throws(() =>
    peacekeepingPeriod(2023, [
      { funding_source: "other_assessed", financial_year: "2023/24" },
    ]),
  );
});

test("every overview year: peacekeeping periods agree with the records", () => {
  for (const name of fs.readdirSync("public/data")) {
    const match = name.match(/^secretariat-overview-(\d{4})\.json$/);
    if (!match) continue;
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    const pko = data.records.filter(
      (r) => r.funding_source === "other_assessed",
    );
    peacekeepingPeriod(Number(match[1]), pko);
    for (const record of data.records) recordMeasure(record);
  }
});
