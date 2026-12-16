import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { negativeAmounts } = await moduleAt("src/lib/negativeAmounts.ts");
const { contributorCategoryViews, getTotalContributions } = await moduleAt(
  "src/lib/contributors.ts",
);

test("negative rows: sorted, summed, non-numbers fail", () => {
  const result = negativeAmounts(
    [
      { n: "a", v: 5 },
      { n: "b", v: -2 },
      { n: "c", v: -7 },
      { n: "d", v: 0 },
    ],
    (item) => item.v,
    (item) => item.n,
  );
  assert.deepEqual(
    result.rows.map((row) => row.label),
    ["c", "b"],
  );
  assert.equal(result.total, -9);
  assert.throws(() =>
    negativeAmounts(
      [{ v: Number.NaN }],
      (item) => item.v,
      () => "x",
    ),
  );
});

test("2025 contributors: drawn tiles plus listed negatives equal the headline", () => {
  const data = JSON.parse(
    fs.readFileSync("public/data/donors-2025.json", "utf8"),
  );
  const contributors = Object.entries(data)
    .map(([name, info]) => ({ ...info, name }))
    .flatMap(contributorCategoryViews);
  const totals = contributors.map((item) =>
    getTotalContributions(item.contributions),
  );
  const headline = totals.reduce((sum, value) => sum + value, 0);
  const drawn = totals
    .filter((value) => value > 0)
    .reduce((sum, value) => sum + value, 0);
  const negatives = negativeAmounts(
    contributors,
    (item) => getTotalContributions(item.contributions),
    (item) => item.name,
  );
  assert.ok(Math.abs(drawn + negatives.total - headline) < 1);
  // ITC 2025 (CEB, 20 November 2026) adds reported negatives: ILO -1.8M
  // and TradeMark Africa -3.6M.
  assert.ok(
    Math.abs(negatives.total / 1e6 + 281.6) < 5,
    `negatives ${negatives.total / 1e6}M`,
  );
});

test("trust-fund contributors: drawn flows plus listed negatives equal the total", () => {
  for (const name of fs.readdirSync("public/data")) {
    if (!/^trust-fund-contributors-\d{4}\.json$/.test(name)) continue;
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    const flows = data.contributors.flatMap((contributor) =>
      (contributor.flows ?? []).map((flow) => ({ contributor, flow })),
    );
    const signed = flows.reduce((sum, { flow }) => sum + flow.amount_usd, 0);
    const drawn = flows
      .filter(({ flow }) => flow.amount_usd > 0)
      .reduce((sum, { flow }) => sum + flow.amount_usd, 0);
    const negatives = negativeAmounts(
      flows,
      ({ flow }) => flow.amount_usd,
      ({ contributor }) => contributor.name,
    );
    assert.ok(Math.abs(drawn + negatives.total - signed) < 1, name);
  }
});

test("trust-fund statement: contributor rows + adjustments = statement total, every year", async () => {
  const { trustFundStatementReconciliation } = await moduleAt(
    "src/lib/trustFundStatement.ts",
  );
  for (const name of fs.readdirSync("public/data")) {
    if (!/^trust-fund-contributors-\d{4}\.json$/.test(name)) continue;
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    const result = trustFundStatementReconciliation(data);
    assert.ok(result.balanced, name);
  }
  const broken = trustFundStatementReconciliation({
    meta: {
      contributor_total_usd: 10,
      adjustment_total_usd: -2,
      unallocated_residual_usd: 0,
      statement_total_usd: 9,
    },
    adjustments: [{ label: "x", amount_usd: -2 }],
  });
  assert.equal(broken.balanced, false);
});

test("trust-fund sidebar: CER 2022 statement line shows the 24.8M difference", async () => {
  const { fundStatementLine } = await moduleAt("src/lib/trustFundStatement.ts");
  const data = JSON.parse(
    fs.readFileSync("public/data/trust-fund-contributors-2022.json", "utf8"),
  );
  const line = fundStatementLine(data, new Set(["CER"]));
  assert.equal(line.statement, 469854630 + 1647419);
  assert.ok(Math.abs(line.difference / 1e6 - 24.76) < 0.01);
  assert.equal(fundStatementLine(data, new Set(["NO-SUCH-FUND"])), null);
});
