import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  PKO_YEAR_KEY_CONVENTION,
  fiscalYearFromEnd,
  parseFiscalYearLabel,
  pkoFiscalYear,
  pkoFileKey,
} = await moduleAt("src/lib/fiscalYears.ts");

test("fiscal year labels parse and reject non-cycles", () => {
  assert.deepEqual(parseFiscalYearLabel("2024/25"), {
    start: 2024,
    end: 2025,
    label: "2024/25",
  });
  assert.deepEqual(parseFiscalYearLabel("1999/2000"), fiscalYearFromEnd(2000));
  assert.equal(parseFiscalYearLabel("2099/00").end, 2100);
  assert.throws(() => parseFiscalYearLabel("2024/26"));
  assert.throws(() => parseFiscalYearLabel("2024"));
  assert.throws(() => parseFiscalYearLabel("2024-25"));
});

test("start-keyed and end-keyed PKO files map to the same cycle", () => {
  assert.equal(pkoFiscalYear("budget-pko-expenditure", 2024).label, "2024/25");
  assert.equal(pkoFiscalYear("budget-audited-pko", 2024).label, "2023/24");
  assert.equal(pkoFileKey("budget-pko-expenditure", 2025), 2024);
  assert.equal(pkoFileKey("budget-audited-pko", 2025), 2025);
});

const pkoFiles = fs
  .readdirSync("public/data")
  .map((name) => {
    const match =
      /^(budget-pko(?:-approved|-proposed|-expenditure)?|budget-audited-pko|peacekeeping-contributors)-(\d{4})\.json$/.exec(
        name,
      );
    return match && { name, dataset: match[1], key: Number(match[2]) };
  })
  .filter(Boolean);

test("every PKO file states fiscalYearEnd, and it agrees with its label and key", () => {
  assert.ok(pkoFiles.length >= 20, `only ${pkoFiles.length} PKO files`);
  for (const { name, dataset, key } of pkoFiles) {
    assert.ok(Object.hasOwn(PKO_YEAR_KEY_CONVENTION, dataset), name);
    const { meta } = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    const label = meta.fiscalYear ?? meta.fiscal_year;
    const end = meta.fiscalYearEnd ?? meta.fiscal_year_end;
    assert.equal(typeof end, "number", `${name}: no fiscal year end`);
    assert.equal(parseFiscalYearLabel(label).end, end, name);
    assert.equal(pkoFiscalYear(dataset, key).end, end, name);
  }
});
