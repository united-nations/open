import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { partOrder, sectionKey, compareSectionCodes, comparePartCodes } =
  await moduleAt("src/lib/programmeBudgetOrder.ts");

test("every part and section of the programme budget files has a known order", () => {
  const files = fs
    .readdirSync("public/data")
    .filter((name) =>
      /^budget-ppb-(expenditure|approved|proposed)-\d{4}\.json$/.test(name),
    );
  assert.ok(files.length > 0, "no budget-ppb-<stage>-*.json files");
  const unknown = [];
  for (const file of files) {
    const { nodes } = JSON.parse(
      fs.readFileSync(`public/data/${file}`, "utf8"),
    );
    for (const node of nodes) {
      if (node.tier === "part" && partOrder(node.code) === null)
        unknown.push(`${file}: part ${node.code}`);
      if (node.tier === "section" && sectionKey(node.code) === null)
        unknown.push(`${file}: section ${node.code}`);
    }
  }
  assert.deepEqual(unknown, []);
});

test("unknown codes sort last", () => {
  assert.deepEqual(["29A", null, "3", "29", "X"].sort(compareSectionCodes), [
    "3",
    "29",
    "29A",
    null,
    "X",
  ]);
  assert.ok(comparePartCodes("NOPE", "I") > 0);
});
