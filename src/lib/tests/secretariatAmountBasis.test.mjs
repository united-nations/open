import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  recordMeasure,
  recordsMeasure,
  peacekeepingPeriod,
  locationPeriodSentence,
} = await moduleAt("src/lib/secretariatAmountBasis.ts");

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
    recordMeasure({
      funding_source: "regular_budget",
      amountBasis: "preliminary_expenditure",
    }),
    "preliminary expenditure",
  );
  const overview2025 = JSON.parse(
    fs.readFileSync("public/data/secretariat-overview-2025.json"),
  );
  for (const record of overview2025.records.filter(
    (r) => r.funding_source === "regular_budget",
  ))
    assert.equal(record.amountBasis, "preliminary_expenditure");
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

test("location period: follows each record's financial year", () => {
  const overview = JSON.parse(
    fs.readFileSync("public/data/secretariat-overview-2025.json", "utf8"),
  );
  const of = (code) => overview.records.filter((r) => r.code === code);
  // UNTSO and UNMOGIP are calendar-year regular budget, not July–June.
  for (const code of ["UNTSO", "UNMOGIP"])
    assert.equal(
      locationPeriodSentence(2025, of(code)),
      "Amounts cover calendar year 2025.",
    );
  assert.equal(
    locationPeriodSentence(2025, of("UNOAU")),
    "Peacekeeping budget amounts cover 2024/25 (July 2024 to June 2025); other amounts cover calendar year 2025.",
  );
  assert.equal(
    locationPeriodSentence(2025, [
      { funding_source: "other_assessed", financial_year: "2024/25" },
    ]),
    "Amounts cover 2024/25 (July 2024 to June 2025).",
  );
  assert.equal(locationPeriodSentence(2025, []), null);
  assert.throws(() =>
    locationPeriodSentence(2025, [
      { funding_source: "regular_budget", financial_year: "2024" },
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

test("ITC converted amount cites its own year's source", async () => {
  const { convertedAmount } = await moduleAt("src/lib/secretariatPerimeter.ts");
  const refs = {};
  for (const year of [2021, 2024]) {
    const data = JSON.parse(
      fs.readFileSync(`public/data/secretariat-overview-${year}.json`, "utf8"),
    );
    refs[year] = convertedAmount(data.records, "ITC")?.reference;
  }
  assert.equal(refs[2024], "A/80/6 (Sect. 13), table 13.4");
  assert.ok(refs[2021] && !refs[2021].includes("A/80/6"), refs[2021]);
});
