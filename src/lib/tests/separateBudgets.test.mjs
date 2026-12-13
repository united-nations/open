import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  SEPARATE_BUDGET_SECTIONS,
  separateFromSearch,
  withSeparate,
  withoutSeparateBudgets,
} = await moduleAt("src/lib/separateBudgets.ts");
const { budgetFundingAggregate } = await moduleAt(
  "src/lib/sources/budgetSrc.ts",
);
const { checkParts } = await moduleAt("src/lib/sources/parts.ts");

const read = (year) =>
  JSON.parse(
    fs.readFileSync(`public/data/budget-ppb-expenditure-${year}.json`, "utf8"),
  );
const xb = (node) => node.metricValues?.expenditure?.extrabudgetary ?? 0;
const root = (data) => data.nodes.find((node) => node.parentId === null);
const years = fs
  .readdirSync("public/data")
  .map((file) => file.match(/^budget-ppb-expenditure-(\d{4})\.json$/)?.[1])
  .filter(Boolean)
  .map(Number);

test("PPB 2024 XB: 9,238m with, 2,970m without the separate budgets", () => {
  const data = read(2024);
  assert.ok(Math.abs(xb(root(data)) / 1e6 - 9238) <= 1);
  const without = withoutSeparateBudgets(data);
  assert.ok(Math.abs(xb(root(without)) / 1e6 - 2970) <= 1);
  // The regular-budget grants stay.
  assert.equal(
    root(without).metricValues.expenditure.regular_budget,
    root(data).metricValues.expenditure.regular_budget,
  );
  // The input is not changed.
  assert.ok(Math.abs(xb(root(data)) / 1e6 - 9238) <= 1);
});

test("the sections are UN-Women, UNHCR and UNRWA in every year", () => {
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

test("every parent still adds up, and the root XB citations sum to the root XB", () => {
  for (const year of years) {
    const original = read(year);
    const without = withoutSeparateBudgets(original);
    const byParent = new Map();
    for (const node of without.nodes)
      if (node.parentId)
        byParent.set(node.parentId, [
          ...(byParent.get(node.parentId) ?? []),
          node,
        ]);
    for (const node of without.nodes) {
      if (!["whole", "part"].includes(node.tier)) continue;
      const children = byParent.get(node.id) ?? [];
      const sum = children.reduce((total, child) => total + xb(child), 0);
      const before = original.nodes.find((item) => item.id === node.id);
      const beforeSum = original.nodes
        .filter((item) => item.parentId === node.id)
        .reduce((total, child) => total + xb(child), 0);
      // The difference between a parent and its children does not change.
      assert.ok(
        Math.abs(xb(node) - sum - (xb(before) - beforeSum)) < 0.01,
        `${year} ${node.id}`,
      );
    }
    const top = root(without);
    const evidence = top.metricSources?.expenditure?.extrabudgetary ?? [];
    if (!evidence.length) continue;
    const aggregate = budgetFundingAggregate(
      top,
      "extrabudgetary",
      evidence,
      xb(top),
    );
    const check = checkParts(aggregate);
    assert.equal(check.status, "ok", `${year}: ${JSON.stringify(check)}`);
  }
});

test("URL key: default writes nothing, other keys stay", () => {
  assert.equal(separateFromSearch(""), "include");
  assert.equal(separateFromSearch("?separate=exclude&view=x"), "exclude");
  assert.equal(separateFromSearch("?separate=other"), "include");
  assert.equal(
    withSeparate(
      "/secretariat/programme-budget/?year=2024#regular-budget=x",
      "exclude",
    ),
    "/secretariat/programme-budget/?year=2024&separate=exclude#regular-budget=x",
  );
  assert.equal(
    withSeparate("/p/?separate=exclude&sources=1", "include"),
    "/p/?sources=1",
  );
});

test("excluded, each entity keeps what the Secretariat overview shows", () => {
  // The overview (Annual Report on the Work of the Organization) has only the
  // regular-budget grant of these three entities, no extrabudgetary rows.
  const codes = { 17: "UN Women", 25: "UNHCR", 26: "UNRWA" };
  for (const year of [2023, 2024, 2025]) {
    const overviewFile = `public/data/secretariat-overview-${year}.json`;
    if (!fs.existsSync(overviewFile)) continue;
    const overview = JSON.parse(fs.readFileSync(overviewFile, "utf8"));
    const without = withoutSeparateBudgets(read(year));
    for (const [code, entity] of Object.entries(codes)) {
      const rows = overview.records.filter((row) => row.code === entity);
      assert.ok(rows.length, `${year} ${entity} in the overview`);
      assert.deepEqual(
        [...new Set(rows.map((row) => row.funding_source))],
        ["regular_budget"],
        `${year} ${entity}: overview has regular budget only`,
      );
      const overviewAmount = rows.reduce((sum, row) => sum + row.amount, 0);
      const section = without.nodes.find(
        (node) => node.tier === "section" && node.code === code,
      );
      assert.equal(xb(section), 0, `${year} section ${code} has no XB left`);
      assert.ok(section.amount > 0, `${year} section ${code} keeps its grant`);
      // The proposed programme budget rounds to hundreds of dollars.
      assert.ok(
        Math.abs(section.amount - overviewAmount) < 1000,
        `${year} ${entity}: ${section.amount} vs overview ${overviewAmount}`,
      );
    }
  }
});
