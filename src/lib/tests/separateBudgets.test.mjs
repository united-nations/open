import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { SEPARATE_BUDGET_SECTIONS } = await moduleAt(
  "src/lib/separateBudgets.ts",
);

const read = (year) =>
  JSON.parse(
    fs.readFileSync(`public/data/budget-ppb-expenditure-${year}.json`, "utf8"),
  );
const years = fs
  .readdirSync("public/data")
  .map((file) => file.match(/^budget-ppb-expenditure-(\d{4})\.json$/)?.[1])
  .filter(Boolean)
  .map(Number);

test("the sections are UN Women, UNHCR and UNRWA in every year", () => {
  const acronyms = { 17: /UN.?Women/i, 25: /UNHCR/, 26: /UNRWA/ };
  for (const year of years.filter((year) => year >= 2019)) {
    for (const code of Object.keys(SEPARATE_BUDGET_SECTIONS)) {
      const section = read(year).nodes.find(
        (node) => node.tier === "section" && node.code === code,
      );
      assert.ok(section, `${year} section ${code}`);
      const names = [section.label, section.entity?.acronym ?? ""].join(" ");
      const unitNames = read(year)
        .nodes.filter((node) => node.parentId === section.id)
        .map((node) => node.entity?.acronym ?? "")
        .join(" ");
      assert.match(
        `${names} ${unitNames}`,
        acronyms[code],
        `${year} section ${code}: ${names}`,
      );
    }
  }
});
