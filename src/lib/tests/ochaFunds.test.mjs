import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { sumOchaAmounts } = await moduleAt("src/lib/ochaFunds.ts");
const { deepLinkHref } = await moduleAt("src/lib/deepLinks.ts");
test("OCHA portfolios sum observed measures without inventing missing observations", () => {
  assert.equal(sumOchaAmounts([]), null);
  assert.equal(sumOchaAmounts([null, undefined]), null);
  assert.equal(sumOchaAmounts([0, null]), 0);
  assert.equal(sumOchaAmounts([15, -2, null]), 13);
});
test("OCHA fund links retain the independent fund and year", () => {
  assert.equal(
    deepLinkHref({
      drawer: "ochaFund",
      value: "cbpf-pakistan-ap-rhpf",
      year: 2025,
    }),
    "/system/pooled-funds/?year=2025#ocha-fund=cbpf-pakistan-ap-rhpf",
  );
});
