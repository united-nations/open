import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const overview = (year) =>
  JSON.parse(
    fs.readFileSync(`public/data/secretariat-overview-${year}.json`, "utf8"),
  );

test("the ITC 2024 extrabudgetary amount is labelled a budget estimate", () => {
  const data = overview(2024);
  const itc = data.entities.find((entity) => entity.code === "ITC");
  const cell = itc.cells.find((c) => c.funding_source === "extrabudgetary");
  assert.equal(cell.amountBasis, "budget_estimate");
  assert.equal(cell.basisSource, "A/79/6");
  // The amount stays as published, so bridges that use it stay valid.
  assert.equal(cell.amount_exact, "125294282.0");
  const record = data.records.find((r) => r.id === cell.record_ids[0]);
  assert.equal(record.amountBasis, "budget_estimate");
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
