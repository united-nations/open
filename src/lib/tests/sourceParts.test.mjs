// Every marked aggregate family: its parts sum to its total, over all data
// files. A new mismatch fails here, and the overlay shows it in red.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { PARTS_FAMILIES, checkParts } = await moduleAt(
  "src/lib/sources/parts.ts",
);
const {
  budgetNodeAggregate,
  budgetNodeAmount,
  budgetCalculationAggregate,
  budgetFundingAggregate,
  budgetRowsAggregate,
} = await moduleAt("src/lib/sources/budgetSrc.ts");
const { budgetFundingEntries } = await moduleAt("src/lib/budgetFunding.ts");
const ceb = await moduleAt("src/lib/sources/cebSrc.ts");
const { collectBudgetNodeSources } = await moduleAt(
  "src/lib/budgetSourceCollection.ts",
);

const DATA = "public/data";
const files = (pattern) =>
  fs
    .readdirSync(DATA)
    .filter((file) => pattern.test(file))
    .sort();
const json = (file) => JSON.parse(fs.readFileSync(path.join(DATA, file), "utf8"));
const yearOf = (file) => Number(file.match(/(\d{4})\.json$/)[1]);

const tested = new Set();
function expectSums(family, id, aggregate, failures) {
  tested.add(family);
  const { ok, difference } = checkParts(aggregate);
  if (!ok) failures.push(`${id}: ${aggregate.parts.length} parts, difference ${difference}`);
}

// Children plus the stated eliminations and rounding do not reach these
// totals. UNEP 2024: the annex totals sum to 921,522,000 but the export's
// expenseReconciliation.detailTotal is 921,521,000 (a USD 1,000 rounding step
// that no field states). The overlay shows it in red. Any other mismatch fails.
const KNOWN_BUDGET_DIFFERENCES = new Set([
  "budget-trust-funds-2024.json xb-entity:UNEP",
]);

test("budget-node: operands, else children, sum to each node", () => {
  const failures = [];
  const known = new Set();
  for (const file of files(/^budget-(ppb|pko|audited|trust-funds)-.*\d{4}\.json$/)) {
    const nodes = json(file).nodes;
    const children = {};
    for (const node of nodes)
      if (node.parentId) (children[node.parentId] ??= []).push(node);
    for (const node of nodes) {
      const metric = /approved/.test(file)
        ? "approved"
        : /proposed/.test(file)
          ? "proposed"
          : "expenditure";
      if (budgetNodeAmount(node, metric) == null) continue;
      const aggregate = budgetNodeAggregate(node, metric, children[node.id]);
      if (!aggregate.parts.length) continue; // a leaf with evidence only
      const id = `${file} ${node.id}`;
      if (KNOWN_BUDGET_DIFFERENCES.has(id)) {
        assert.equal(checkParts(aggregate).ok, false, `${id} now sums; drop it from the list`);
        known.add(id);
        continue;
      }
      expectSums("budget-node", id, aggregate, failures);
    }
  }
  // PeacekeepingMissionSidebar: an account total and its breakdown rows.
  for (const file of files(/^budget-pko-.*\d{4}\.json$/)) {
    for (const account of json(file).peacekeepingSupplement?.accounts ?? []) {
      if (!account.breakdown?.length) continue;
      expectSums(
        "budget-node",
        `${file} account ${account.code}`,
        budgetRowsAggregate(
          account.code,
          account.amount,
          account.breakdown.map((row) => ({ ...row, references: [row.source] })),
        ),
        failures,
      );
    }
  }
  assert.deepEqual(failures, []);
  assert.deepEqual([...known].sort(), [...KNOWN_BUDGET_DIFFERENCES].sort());
});

test("budget-calculation: complete operand sets sum to the node amount", async () => {
  const failures = [];
  for (const file of files(/^budget-ppb-\d{4}\.json$/)) {
    for (const node of json(file).nodes) {
      const references = collectBudgetNodeSources(node, "expenditure");
      if (!references.every((source) => source.operand?.currency === "USD")) continue;
      expectSums(
        "budget-calculation",
        `${file} ${node.id}`,
        budgetCalculationAggregate(references, node.amount, node.label),
        failures,
      );
    }
  }
  // BudgetTreemap header: the root's funding-source totals and their evidence.
  const { budgetTrendSources } = await moduleAt("src/lib/budgetTrendSources.ts");
  for (const file of files(/^budget-ppb-(approved-|proposed-|expenditure-)?\d{4}\.json$/)) {
    const metric = /approved/.test(file)
      ? "approved"
      : /proposed/.test(file)
        ? "proposed"
        : "expenditure";
    const nodes = json(file).nodes;
    const root = nodes.find((node) => node.parentId === null);
    for (const [funding, amount] of budgetFundingEntries(root)) {
      const evidence = budgetTrendSources(nodes, root, metric, [funding]);
      if (!evidence.some((source) => source.operand)) continue;
      expectSums(
        "budget-calculation",
        `${file} root ${funding}`,
        budgetFundingAggregate(root, funding, evidence, amount),
        failures,
      );
    }
  }
  // BudgetSidebar: each funding-source figure and its operands.
  for (const file of files(/^budget-(ppb|pko|audited|trust-funds)-.*\d{4}\.json$/)) {
    const metric = /approved/.test(file)
      ? "approved"
      : /proposed/.test(file)
        ? "proposed"
        : "expenditure";
    for (const node of json(file).nodes) {
      for (const [funding, amount] of budgetFundingEntries(node)) {
        const references =
          node.metricSources?.[metric]?.[funding] ??
          (metric === "expenditure" && node.sources?.[funding]
            ? [node.sources[funding]]
            : []);
        if (!references.some((source) => source.operand)) continue;
        expectSums(
          "budget-calculation",
          `${file} ${node.id} ${funding}`,
          budgetFundingAggregate(node, funding, references, amount),
          failures,
        );
      }
    }
  }
  assert.deepEqual(failures, []);
});

test("contributor-rows: contributor rows sum to each file's stated total", () => {
  const failures = [];
  const rows = (file, total, list) =>
    expectSums(
      "contributor-rows",
      file,
      budgetRowsAggregate(
        file,
        total,
        list.map(([label, amount]) => ({ label, amount, references: [] })),
      ),
      failures,
    );
  for (const file of files(/^regular-budget-contributors-\d{4}\.json$/)) {
    const data = json(file);
    rows(file, data.meta.assessment_total, data.contributors.map((c) => [c.name, c.assessment_amount]));
  }
  for (const file of files(/^peacekeeping-contributors-\d{4}\.json$/)) {
    const data = json(file);
    rows(file, data.meta.total_net_assessment, data.contributors.map((c) => [c.name, c.net_assessment]));
  }
  for (const file of files(/^trust-fund-contributors-\d{4}\.json$/)) {
    const data = json(file);
    rows(
      file,
      data.meta.contributor_total_usd,
      data.contributors.flatMap((c) => c.flows.map((flow) => [c.name, flow.amount_usd])),
    );
  }
  assert.deepEqual(failures, []);
});

test("ceb-entities: revenue by financing instrument sums to the total", () => {
  const failures = [];
  for (const file of files(/^entity-revenue-\d{4}\.json$/)) {
    for (const [entity, record] of Object.entries(json(file))) {
      if (!record.by_type) continue;
      expectSums("ceb-entities", `${file} ${entity}`, ceb.entityRevenueAggregate(entity, yearOf(file), record), failures);
    }
  }
  for (const file of files(/^entity-spending-\d{4}\.json$/)) {
    const rows = json(file);
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    expectSums(
      "ceb-entities",
      file,
      ceb.cebAggregate("entity-spending", yearOf(file), "all", total,
        rows.map((row) => [row.entity, row.amount, `[entity=${row.entity}].amount`])),
      failures,
    );
  }
  assert.deepEqual(failures, []);
});

test("ceb-countries: each country total is the sum of its organizations", () => {
  const failures = [];
  for (const file of files(/^country-expenses-\d{4}\.json$/))
    for (const country of json(file))
      expectSums("ceb-countries", `${file} ${country.iso3}`, ceb.countryAggregate(yearOf(file), country), failures);
  assert.deepEqual(failures, []);
});

test("ceb-sdgs: each goal total is the sum of its organizations", () => {
  const failures = [];
  for (const file of files(/^sdg-expenses-\d{4}\.json$/))
    for (const [goal, data] of Object.entries(json(file)))
      expectSums("ceb-sdgs", `${file} ${goal}`, ceb.sdgAggregate(yearOf(file), goal, data), failures);
  assert.deepEqual(failures, []);
});

test("ceb-contributors: organization × instrument rows sum to the contributor total", async () => {
  const { getTotalContributions } = await moduleAt("src/lib/contributors.ts");
  const failures = [];
  for (const file of files(/^donors-\d{4}\.json$/))
    for (const [name, donor] of Object.entries(json(file)))
      expectSums(
        "ceb-contributors",
        `${file} ${name}`,
        ceb.contributorAggregate(yearOf(file), name, donor.contributions, getTotalContributions(donor.contributions)),
        failures,
      );
  assert.deepEqual(failures, []);
});

test("ceb-functions: functions sum to the year total", () => {
  const failures = [];
  for (const record of json("function-expenses.json").data)
    expectSums("ceb-functions", `function-expenses.json ${record.year}`, ceb.functionsAggregate(record), failures);
  assert.deepEqual(failures, []);
});

test("ceb-personnel: organizations sum to the staff total", () => {
  const failures = [];
  for (const file of files(/^personnel-\d{4}\.json$/))
    expectSums("ceb-personnel", file, ceb.personnelAggregate(json(file)), failures);
  assert.deepEqual(failures, []);
});

test("pooled-funds: funds sum to each yearly total", async () => {
  const { pooledFundsAggregate } = await moduleAt("src/lib/sources/pooledSrc.ts");
  const failures = [];
  for (const file of files(/^pooled-funds-\d{4}\.json$/)) {
    const data = json(file);
    for (const [metric, total] of Object.entries(data.totals)) {
      if (total === null) continue;
      const funds = Object.entries(data.funds)
        .filter(([, fund]) => fund[metric] != null)
        .map(([id, fund]) => ({ id, amount: fund[metric] }));
      const aggregate = pooledFundsAggregate(data.year, metric, data.snapshotAt, funds, total);
      expectSums("pooled-funds", `${file} ${metric}`, aggregate, failures);
    }
  }
  assert.deepEqual(failures, []);
});

test("secretariat-records: records sum to the overview total", async () => {
  const { secretariatAggregate } = await moduleAt(
    "src/lib/sources/secretariatSrc.ts",
  );
  const failures = [];
  for (const file of files(/^secretariat-overview-\d{4}\.json$/)) {
    const data = json(file);
    const aggregate = secretariatAggregate(file, data.records, data.meta.total);
    for (const part of aggregate.parts)
      assert.match(part.from, /^data\/\S+\.csv row \d+ · /, `${file} ${part.label}`);
    expectSums("secretariat-records", file, aggregate, failures);
    // SecretariatOverview header: an entity's records sum to its cells.
    for (const entity of data.entities) {
      expectSums(
        "secretariat-records",
        `${file} ${entity.code}`,
        secretariatAggregate(
          entity.code,
          data.records.filter((record) => record.code === entity.code),
          entity.cells.reduce((sum, cell) => sum + cell.amount, 0),
        ),
        failures,
      );
    }
  }
  assert.deepEqual(failures, []);
});

test("series: chart tooltip rows sum to the shown total", async () => {
  const { seriesAggregate } = await moduleAt("src/lib/sources/seriesSrc.ts");
  const failures = [];
  for (const point of json("entity-trends.json").entities.UNDP ?? []) {
    expectSums(
      "series",
      `entity-trends.json UNDP ${point.year}`,
      seriesAggregate(`UNDP ${point.year}`, [
        { name: "Revenue", value: point.revenue },
        { name: "Expenses", value: point.expenses },
      ], "entity-trends.json"),
      failures,
    );
  }
  assert.deepEqual(failures, []);
});

test("every aggregate family has a data test, and every marked id uses one", () => {
  // Runs last: node --test runs tests in file order.
  assert.deepEqual([...tested].sort(), [...PARTS_FAMILIES].sort());
  const used = new Set();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name)) {
        for (const match of fs.readFileSync(full, "utf8").matchAll(/partsId\(\s*"([^"]+)"/g))
          used.add(match[1]);
      }
    }
  };
  walk("src");
  for (const family of used) assert.ok(PARTS_FAMILIES.includes(family), family);
});
