import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { notFinalReference, NOT_FINAL_EXPENDITURE_SECTIONS } = await moduleAt(
  "src/lib/provisionalExpenditure.ts",
);

test("not-final note: only the reviewed sections of the year's edition", () => {
  const ref = (symbol) => ({ symbol, url: "u" });
  assert.ok(notFinalReference(2025, [ref("A/81/6 (Sect. 27)")]));
  assert.ok(notFinalReference(2025, [ref("A/81/6 (Sect. 4)")]));
  assert.equal(notFinalReference(2025, [ref("A/81/6 (Sect. 17)")]), undefined);
  assert.equal(notFinalReference(2025, [ref("A/80/6 (Sect. 27)")]), undefined);
  assert.ok(notFinalReference(2024, [ref("A/80/6 (Sect. 29D)")]));
  assert.equal(notFinalReference(2023, [ref("A/79/6 (Sect. 27)")]), undefined);
});

test("every listed section is cited by the expenditure file of its year", () => {
  for (const [year, { document, sections }] of Object.entries(
    NOT_FINAL_EXPENDITURE_SECTIONS,
  )) {
    const text = fs.readFileSync(
      `public/data/budget-ppb-expenditure-${year}.json`,
      "utf8",
    );
    for (const section of sections)
      assert.ok(
        text.includes(`"${document} (Sect. ${section})`),
        `${year} ${section}`,
      );
  }
});
