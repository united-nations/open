import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const overview = (year) =>
  JSON.parse(
    fs.readFileSync(`public/data/secretariat-overview-${year}.json`, "utf8"),
  );

test("records carry no amount-basis labels of their own", () => {
  for (const year of [2019, 2020, 2021, 2022, 2023, 2024, 2025]) {
    const data = overview(year);
    for (const record of data.records) {
      assert.equal(record.amountBasis, undefined);
      assert.equal(record.basisSource, undefined);
    }
    for (const entity of data.entities)
      for (const cell of entity.cells)
        assert.equal(cell.amountBasis, undefined);
  }
});

test("ITC extrabudgetary amounts: Swiss francs at the same-year rate of the budget document", () => {
  // e.g. CHF 102,991.9 thousand / 0.8758, the rate A/80/6 applies to 2024 expenditure.
  for (const [year, exact, reference] of [
    [2019, "91775723", "A/75/6"],
    [2020, "91826634", "A/76/6"],
    [2022, "115201322", "A/78/6"],
    [2024, "117597511", "A/80/6"],
    [2025, "131470920", "A/81/6"],
  ]) {
    const [record] = overview(year).records.filter(
      (r) => r.code === "ITC" && r.funding_source === "extrabudgetary",
    );
    assert.equal(record.amount_exact, exact, String(year));
    assert.equal(record.reference, reference, String(year));
  }
});

test("2025 peacekeeping rows are 2024/25 expenditure; IRMCT 2025 as compiled", () => {
  const data = overview(2025);
  const record = (code) =>
    data.records.filter(
      (r) => r.code === code && r.funding_source === "other_assessed",
    );
  const [minurso] = record("MINURSO");
  assert.equal(minurso.amount, 64732400);
  assert.equal(minurso.financial_year, "2024/25");
  const [irmct] = data.records.filter(
    (r) => r.original_code === "MICT" && r.funding_source === "other_assessed",
  );
  assert.equal(irmct.reference, "A/80/505");
  assert.equal(irmct.amount, 60964000);
});

test("every peacekeeping record has a July-June financial year", () => {
  const PEACEKEEPING =
    /^A\/(74\/7(36|43)|75\/(786|656)|76\/(717|596)|77\/(779|631)|78\/(726|638)|79\/(788|680)|80\/(643|631))$/;
  for (const year of [2019, 2020, 2021, 2022, 2023, 2024, 2025])
    for (const record of overview(year).records)
      if (PEACEKEEPING.test(record.reference))
        assert.match(record.financial_year, /^\d{4}\/\d{2}$/);
});
