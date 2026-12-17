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
  // CHF 102,991.9 thousand at 0.8758, the rate A/80/6 applies to 2024 expenditure (owner decision B3).
  assert.equal(cell.amount_exact, "117597511");
  const record = data.records.find((r) => r.id === cell.record_ids[0]);
  assert.equal(record.amountBasis, "converted_expenditure");
  assert.equal(record.basisSource, "A/80/6 (Sect. 13), table 13.4");
  // The input row's own citation stays as published.
  assert.equal(record.reference, "A/80/6");
});

test("every cell states its amount basis; only ITC is converted", () => {
  for (const year of [2019, 2020, 2021, 2022, 2023, 2024, 2025]) {
    const data = overview(year);
    for (const entity of data.entities)
      for (const cell of entity.cells)
        assert.ok(cell.amountBasis, `${year}:${entity.code}`);
    const converted = data.entities.flatMap((entity) =>
      entity.cells
        .filter((cell) => cell.amountBasis === "converted_expenditure")
        .map((cell) => `${year}:${entity.code}:${cell.funding_source}`),
    );
    assert.deepEqual(converted, [`${year}:ITC:extrabudgetary`]);
  }
});

test("ITC 2019 and 2020 extrabudgetary amounts equal the programme budget figures", () => {
  // CHF 91,335.2 thousand / 0.9952 (A/75/6 (Sect. 13), table 13.3) and
  // CHF 86,124.2 thousand / 0.9379 (A/76/6 (Sect. 13), table 13.4).
  for (const [year, exact, source] of [
    [2019, "91775723", "A/75/6 (Sect. 13), table 13.3"],
    [2020, "91826634", "A/76/6 (Sect. 13), table 13.4"],
  ]) {
    const itc = overview(year).entities.find((entity) => entity.code === "ITC");
    const cell = itc.cells.find((c) => c.funding_source === "extrabudgetary");
    assert.equal(cell.amount_exact, exact);
    assert.equal(cell.basisSource, source);
  }
});

test("2025 peacekeeping rows are 2024/25 expenditure; IRMCT 2025 is audited expenditure", () => {
  const data = overview(2025);
  const record = (code) =>
    data.records.filter(
      (r) => r.code === code && r.funding_source === "other_assessed",
    );
  const [minurso] = record("MINURSO");
  assert.equal(minurso.amount, 64732400);
  assert.equal(minurso.amountBasis, "performance_report_expenditure");
  assert.equal(minurso.financial_year, "2024/25");
  const [irmct] = data.records.filter(
    (r) => r.original_code === "MICT" && r.funding_source === "other_assessed",
  );
  // A/81/5/Add.15, statement V, p. 46: actual 2025 expenditure 60,964 thousand.
  assert.equal(irmct.amountBasis, "budget_document_expenditure");
  assert.equal(irmct.basisSource, "A/81/5/Add.15");
  assert.equal(irmct.amount, 60964000);
});

test("every peacekeeping record has a July-June financial year", () => {
  for (const year of [2019, 2020, 2021, 2022, 2023, 2024, 2025])
    for (const record of overview(year).records)
      if (record.amountBasis === "performance_report_expenditure")
        assert.match(record.financial_year, /^\d{4}\/\d{2}$/);
});
