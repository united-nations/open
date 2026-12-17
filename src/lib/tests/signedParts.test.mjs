import assert from "node:assert/strict";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { signedParts, hasNegativePart, NEGATIVE_PARTS_NOTE } = await moduleAt(
  "src/lib/signedParts.ts",
);

test("signed parts keep negative amounts so the parts add up to the net total", () => {
  // WMO 2020 revenue: Other is a negative adjustment.
  const parts = [
    { key: "Assessed", value: 76881200.45 },
    { key: "Voluntary un-earmarked", value: 2118050.96 },
    { key: "Voluntary earmarked", value: 22799547.01 },
    { key: "Other", value: -2621744.05 },
    { key: "Unresolved", value: 0 },
    { key: "Missing", value: Number.NaN },
  ];
  const signed = signedParts(parts);
  assert.deepEqual(
    signed.map((part) => part.key),
    ["Assessed", "Voluntary un-earmarked", "Voluntary earmarked", "Other"],
  );
  const net = signed.reduce((sum, part) => sum + part.value, 0);
  assert.ok(Math.abs(net - 99177054.37) < 0.01);
  assert.ok(hasNegativePart(signed));
  assert.equal(signedParts(parts)[3], parts[3]);
});

test("only a negative part needs the not-drawn note", () => {
  assert.equal(hasNegativePart([{ value: 1 }, { value: 0 }]), false);
  assert.equal(hasNegativePart(undefined), false);
  assert.equal(hasNegativePart([{ value: -21900 }]), true);
  assert.match(NEGATIVE_PARTS_NOTE, /^Negative amounts are included in the total but are not drawn\.$/);
});
