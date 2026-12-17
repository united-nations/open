import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { describeSignedBreakdown } = await moduleAt(
  "src/lib/financingInstruments.ts",
);

test("the signed breakdown names the negative instrument and the net total", () => {
  const text = describeSignedBreakdown(
    [
      ["Assessed", 60e6],
      ["Voluntary earmarked", 41.8e6],
      ["Other", -2.62e6],
    ],
    99.18e6,
  );
  assert.match(text, /^Revenue including signed adjustments: \$99\.2M\./);
  assert.match(text, /other activities: −\$2\.6M \(negative adjustment\)\.$/);
  assert.doesNotMatch(text, /Assessed: [^;]*negative/);
});
