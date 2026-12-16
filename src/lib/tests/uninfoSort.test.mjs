import assert from "node:assert/strict";
import test from "node:test";
import { compareUninfo } from "../uninfoSort.ts";

test("unknown UNINFO values sort after zeros, not as zeros (M-03)", () => {
  const rows = [
    {
      id: "unknown",
      required: 147,
      available: 0,
      spent: 0,
      notReported: ["available"],
    },
    { id: "zero", required: 10, available: 10, spent: 0 },
    { id: "gap", required: 50, available: 20, spent: 5 },
    { id: "negative", required: 5, available: 9, spent: 1 },
  ];
  const order = (key) =>
    [...rows].sort((a, b) => compareUninfo(a, b, key)).map((row) => row.id);
  assert.deepEqual(order("funding_gap"), [
    "gap",
    "zero",
    "negative",
    "unknown",
  ]);
  assert.deepEqual(order("available"), ["gap", "zero", "negative", "unknown"]);
  assert.equal(order("required")[0], "unknown");
});
