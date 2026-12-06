import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const overview = (year) =>
  JSON.parse(
    fs.readFileSync(`public/data/secretariat-overview-${year}.json`, "utf8"),
  );

test("the ITC 2024 extrabudgetary amount is labelled converted 2024 expenditure from A/80/6", () => {
  const data = overview(2024);
  const itc = data.entities.find((entity) => entity.code === "ITC");
  const cell = itc.cells.find((c) => c.funding_source === "extrabudgetary");
  assert.equal(cell.amountBasis, "converted_expenditure");
  assert.equal(cell.basisSource, "A/80/6 (Sect. 13), table 13.4");
  // The amount stays as published, so bridges that use it stay valid.
  assert.equal(cell.amount_exact, "125294282.0");
  const record = data.records.find((r) => r.id === cell.record_ids[0]);
  assert.equal(record.amountBasis, "converted_expenditure");
  assert.equal(record.basisSource, "A/80/6 (Sect. 13), table 13.4");
  // The input row's own citation stays as published.
  assert.equal(record.reference, "A/79/6");
});

test("only reviewed cells carry an amount basis", () => {
  for (const year of [2019, 2020, 2021, 2022, 2023, 2024, 2025]) {
    const labelled = overview(year).entities.flatMap((entity) =>
      entity.cells
        .filter((cell) => cell.amountBasis)
        .map((cell) => `${year}:${entity.code}:${cell.funding_source}`),
    );
    assert.deepEqual(
      labelled,
      year === 2024 ? ["2024:ITC:extrabudgetary"] : [],
    );
  }
});
