import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { sumOchaAmounts, ochaFundHref } = await moduleAt("src/lib/ochaFunds.ts");
test("OCHA portfolios sum observed measures without inventing missing observations", () => {
  assert.equal(sumOchaAmounts([]), null);
  assert.equal(sumOchaAmounts([null, undefined]), null);
  assert.equal(sumOchaAmounts([0, null]), 0);
  assert.equal(sumOchaAmounts([15, -2, null]), 13);
});
test("OCHA fund links retain the independent fund and year", () => {
  assert.equal(
    ochaFundHref("cbpf-pakistan-ap-rhpf", 2025),
    "/system/pooled-funds/ocha/?year=2025#fund=cbpf-pakistan-ap-rhpf%402025",
  );
});
