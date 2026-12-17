import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { moduleAt } from "./moduleAt.mjs";
const { buildSystemFlows } = await moduleAt("src/lib/systemFlows.ts");
const { layoutSystemFlows } = await moduleAt("src/lib/systemFlowLayout.ts");
const describe = (_column, key) => ({ label: key, color: "#000" });
const base = {
  revenue: {
    A: { total: 80, by_type: { Assessed: 80 } },
    B: { total: 30, by_type: { Assessed: 30 } },
  },
  contributors: {
    G: {
      group: "Government",
      contributions: { A: { Assessed: 100 }, B: { Assessed: 30 } },
    },
    Refund: {
      group: "Non-Government",
      contributions: { A: { Assessed: -20 } },
    },
  },
  spending: {
    year: 2024,
    entities: {
      A: {
        total: 70,
        geography: [],
        goals: [{ key: "1", label: "SDG1", amount: 50 }],
        geographyDifference: 70,
        goalsDifference: 20,
      },
      B: {
        total: 40,
        geography: [],
        goals: [{ key: "2", label: "SDG2", amount: 45 }],
        geographyDifference: 40,
        goalsDifference: -5,
      },
    },
  },
  functions: { A: { development: 70 }, B: { development: 40 } },
  entities: {
    A: { label: "A", category: "Agencies", color: "#000" },
    B: { label: "B", category: "Funds", color: "#111" },
  },
};
test("Non-SDG and calculated goal balances link to their detail sidebars", () => {
  const input = structuredClone(base);
  input.spending.entities.A.goals.push({
    key: "unallocated",
    label: "Non-SDG",
    amount: 10,
  });
  const graph = buildSystemFlows(
    input,
    {
      funding: "contributor",
      organization: "organization",
      spending: "goal",
      limit: 12,
    },
    describe,
  );
  assert.ok(
    graph.nodes.some(
      (node) => node.detail?.kind === "sdg" && node.detail.value === "0",
    ),
  );
  assert.ok(
    graph.nodes.some(
      (node) => node.detail?.kind === "sdg" && node.detail.value === "-1",
    ),
  );
});
test("a geography scope joins the included organization in location views", () => {
  const input = structuredClone(base);
  input.spending.entities.A.geography = [
    {
      key: "FRA",
      label: "France",
      region: "Europe",
      kind: "country",
      amount: 110,
    },
  ];
  input.spending.entities.A.geographyScope = {
    label: "A incl. B",
    includes: ["B"],
  };
  input.spending.entities.B.geographyIncludedIn = "A";
  const choices = {
    funding: "contributor",
    organization: "organization",
    limit: 12,
  };
  const graph = buildSystemFlows(
    input,
    { ...choices, spending: "country" },
    describe,
  );
  const node = graph.nodes.find((n) => n.id === "1:A");
  assert.equal(node.label, "A incl. B");
  assert.ok(!graph.nodes.some((n) => n.id === "1:B"));
  // Total 70 + 40 against geography 110: no calculated difference remains.
  assert.ok(!graph.links.some((l) => l.target === "2:coverage-difference"));
  // Other views keep the two organizations apart.
  const goals = buildSystemFlows(
    input,
    { ...choices, spending: "goal" },
    describe,
  );
  assert.ok(goals.nodes.some((n) => n.id === "1:B"));
  assert.equal(goals.nodes.find((n) => n.id === "1:A").label, "A");
});
test("category views keep an included organization in its own category", () => {
  const input = structuredClone(base);
  input.spending.entities.A.geography = [
    {
      key: "FRA",
      label: "France",
      region: "Europe",
      kind: "country",
      amount: 110,
    },
  ];
  input.spending.entities.A.geographyScope = {
    label: "A incl. B",
    includes: ["B"],
  };
  input.spending.entities.B.geographyIncludedIn = "A";
  const sums = (graph) => {
    const result = {};
    for (const node of graph.nodes.filter((n) => n.column === 1))
      result[node.id] = [
        graph.links
          .filter((l) => l.target === node.id)
          .reduce((s, l) => s + l.value, 0),
        graph.links
          .filter((l) => l.source === node.id)
          .reduce((s, l) => s + l.value, 0),
      ];
    return result;
  };
  for (const funding of ["contributor", "category", "instrument"]) {
    const graphs = Object.fromEntries(
      ["region", "country", "function", "goal"].map((spending) => [
        spending,
        buildSystemFlows(
          input,
          { funding, organization: "category", spending, limit: 12 },
          describe,
        ),
      ]),
    );
    const expected = { "1:Agencies": [80, 70], "1:Funds": [30, 40] };
    for (const [spending, graph] of Object.entries(graphs))
      assert.deepEqual(sums(graph), expected, `${funding}/${spending}`);
    const country = graphs.country;
    // B's total stays in its category as a difference; A's category carries
    // the locations of both against A's total.
    assert.equal(
      country.links.find(
        (l) => l.source === "1:Funds" && l.target === "2:coverage-difference",
      ).value,
      40,
    );
    assert.equal(
      country.links.find(
        (l) =>
          l.source === "1:Agencies" && l.target === "2:coverage-difference",
      ).value,
      -40,
    );
    assert.match(
      country.nodes.find((n) => n.id === "1:Agencies").note,
      /report B within A/,
    );
    assert.equal(country.nodes.find((n) => n.id === "1:Funds").note, undefined);
    assert.equal(
      graphs.goal.nodes.find((n) => n.id === "1:Agencies").note,
      undefined,
    );
  }
  // In the same category, the merge does not change the category node.
  input.entities.B.category = "Agencies";
  const same = buildSystemFlows(
    input,
    {
      funding: "instrument",
      organization: "category",
      spending: "country",
      limit: 12,
    },
    describe,
  );
  assert.deepEqual(sums(same), { "1:Agencies": [110, 110] });
  assert.ok(!same.links.some((l) => l.target === "2:coverage-difference"));
  assert.equal(same.nodes.find((n) => n.id === "1:Agencies").note, undefined);
});
test("signed inflows and both signs of missing coverage reconcile without clipping", () => {
  const graph = buildSystemFlows(
    base,
    {
      funding: "contributor",
      organization: "organization",
      spending: "goal",
      limit: 12,
    },
    describe,
  );
  for (const [id, rev, exp] of [
    ["1:A", 80, 70],
    ["1:B", 30, 40],
  ]) {
    assert.equal(
      graph.links
        .filter((l) => l.target === id)
        .reduce((s, l) => s + l.value, 0),
      rev,
    );
    assert.equal(
      graph.links
        .filter((l) => l.source === id)
        .reduce((s, l) => s + l.value, 0),
      exp,
    );
  }
  assert.ok(graph.links.some((l) => l.value === -20));
  assert.ok(graph.links.some((l) => l.value === -5));
  const layout = layoutSystemFlows(graph),
    a = layout.nodes.find((n) => n.id === "1:A");
  assert.equal(a.left, 100);
  assert.equal(a.revenue, 80);
  assert.equal(a.spending, 70);
  assert.ok(layout.links.every((l) => !l.path.includes("NaN")));
});
test("tail aggregation and category views preserve net totals", () => {
  for (const organization of ["organization", "category"]) {
    const graph = buildSystemFlows(
      base,
      { funding: "contributor", organization, spending: "goal", limit: 1 },
      describe,
    );
    const mid = new Set(
      graph.nodes.filter((n) => n.column === 1).map((n) => n.id),
    );
    assert.equal(
      graph.links
        .filter((l) => mid.has(l.target))
        .reduce((s, l) => s + l.value, 0),
      110,
    );
    assert.equal(
      graph.links
        .filter((l) => mid.has(l.source))
        .reduce((s, l) => s + l.value, 0),
      110,
    );
  }
});
test("real exports reconcile for every supported year and all selectors", () => {
  const read = (name) =>
    JSON.parse(fs.readFileSync(`public/data/${name}.json`));
  const expense = read("system-flow-spending"),
    fn = read("function-expenses");
  for (const spending of expense.data) {
    const year = spending.year;
    if (
      !fs.existsSync(`public/data/entity-revenue-${year}.json`) ||
      !fs.existsSync(`public/data/donors-${year}.json`) ||
      !fn.data.some((r) => r.year === year)
    )
      continue;
    const revenue = read(`entity-revenue-${year}`),
      contributors = read(`donors-${year}`);
    for (const [name, contributor] of Object.entries(contributors))
      contributor.group =
        name === "Unattributed"
          ? "Unattributed"
          : ["member", "observer", "nonmember"].includes(contributor.status) ||
              (["other", "balance"].includes(contributor.status) &&
                contributor.category === "Government")
            ? "Government"
            : "Non-Government";
    const input = {
      revenue,
      contributors,
      spending,
      functions: fn.data.find((r) => r.year === year).entities,
      entities: {},
    };
    for (const organization of ["organization", "category"])
      for (const funding of ["contributor", "category", "instrument"])
        for (const dimension of ["region", "country", "function", "goal"]) {
          const graph = buildSystemFlows(
            input,
            { funding, organization, spending: dimension, limit: 12 },
            describe,
          );
          const mid = new Set(
            graph.nodes.filter((n) => n.column === 1).map((n) => n.id),
          );
          const total = (side) =>
            graph.links
              .filter((l) => mid.has(l[side]))
              .reduce((s, l) => s + l.value, 0);
          const rev = Object.values(revenue).reduce((s, r) => s + r.total, 0),
            exp = Object.entries(spending.entities).reduce(
              (s, [entity, r]) =>
                s +
                (r.total ??
                  (dimension === "function"
                    ? Object.values(input.functions[entity] ?? {}).reduce(
                        (sum, amount) => sum + amount,
                        0,
                      )
                    : dimension === "goal"
                      ? r.goals.reduce((sum, row) => sum + row.amount, 0)
                      : r.geography.reduce((sum, row) => sum + row.amount, 0))),
              0,
            );
          assert.ok(
            Math.abs(total("target") - rev) < 1,
            `${year}/${funding}/${dimension} revenue`,
          );
          assert.ok(
            Math.abs(total("source") - exp) < 1,
            `${year}/${funding}/${dimension} spending`,
          );
        }
  }
});
test("known regional labels survive missing parent region", () => {
  const input = structuredClone(base);
  input.spending.entities.A.geography = [
    {
      key: "GLOBAL",
      label: "Global - Enabling Function",
      region: "",
      kind: "region",
      amount: 70,
    },
  ];
  const graph = buildSystemFlows(
    input,
    {
      funding: "instrument",
      organization: "category",
      spending: "region",
      limit: 12,
    },
    describe,
  );
  assert.ok(graph.nodes.some((n) => n.label === "Global - Enabling Function"));
});

test("contributor categories use the broad groups and preserve signed amounts", () => {
  const graph = buildSystemFlows(
    base,
    {
      funding: "category",
      organization: "organization",
      spending: "function",
      limit: 12,
    },
    describe,
  );
  assert.deepEqual(
    graph.nodes
      .filter((n) => n.column === 0)
      .map((n) => n.label)
      .sort(),
    ["Government", "Non-Government"],
  );
  assert.equal(
    graph.links
      .filter((l) => l.source === "0:Government")
      .reduce((s, l) => s + l.value, 0),
    130,
  );
  assert.equal(
    graph.links
      .filter((l) => l.source === "0:Non-Government")
      .reduce((s, l) => s + l.value, 0),
    -20,
  );
});
test("explicit instrument order overrides magnitude in the layout", () => {
  const names = [
    "Assessed",
    "Voluntary un-earmarked",
    "Voluntary earmarked",
    "Other",
  ];
  const graph = {
    nodes: [
      ...names.map((label, order) => ({
        id: label,
        label,
        column: 0,
        color: "#000",
        order,
      })),
      { id: "org", label: "org", column: 1, color: "#000" },
    ],
    links: names.map((name, i) => ({
      source: name,
      target: "org",
      value: [2, 1, 100, 10][i],
    })),
  };
  assert.deepEqual(
    layoutSystemFlows(graph)
      .nodes.filter((n) => n.column === 0)
      .sort((a, b) => a.y - b.y)
      .map((n) => n.label),
    names,
  );
});
const { getFlowDetails } = await moduleAt("src/lib/systemFlowDetails.ts");
test("tooltips keep adjustments separate and suppress misleading percentages", () => {
  const graph = buildSystemFlows(
    base,
    {
      funding: "contributor",
      organization: "organization",
      spending: "goal",
      limit: 12,
    },
    describe,
  );
  const a = getFlowDetails(graph, { kind: "node", id: "1:A" });
  assert.equal(a.totals.find((r) => r.label === "Revenue").amount, 80);
  assert.equal(a.totals.find((r) => r.label === "Expenditure").amount, 70);
  assert.deepEqual(a.adjustments, [
    { label: "Revenue adjustments (included)", amount: -20 },
  ]);
  const bad = getFlowDetails(graph, {
    kind: "edge",
    source: "0:G",
    target: "1:A",
  });
  assert.equal(bad.percentages.length, 0);
  const good = getFlowDetails(graph, {
    kind: "edge",
    source: "0:G",
    target: "1:B",
  });
  assert.equal(good.percentages.length, 2);
  assert.ok(good.percentages.every((r) => r.share > 0 && r.share <= 1));
});
test("generated aggregate retains all included items and their totals", () => {
  const graph = buildSystemFlows(
    base,
    {
      funding: "contributor",
      organization: "organization",
      spending: "goal",
      limit: 1,
    },
    describe,
  );
  for (const node of graph.nodes.filter((n) => n.isAggregate)) {
    assert.ok(node.members.length);
    const side = node.column === 2 ? "target" : "source";
    const total = graph.links
      .filter((l) => l[side] === node.id)
      .reduce((sum, l) => sum + l.value, 0);
    assert.equal(
      node.members.reduce(
        (sum, m) => sum + (node.column === 0 ? m.revenue : m.spending),
        0,
      ),
      total,
    );
  }
});
test("reported aggregates and calculated balances remain explorable", () => {
  const input = structuredClone(base);
  input.contributors.Refund.record_kind = "reported_aggregate";
  const full = buildSystemFlows(
    input,
    {
      funding: "contributor",
      organization: "organization",
      spending: "function",
      limit: 12,
    },
    describe,
  );
  assert.deepEqual(full.nodes.find((n) => n.id === "0:G").detail, {
    kind: "donor",
    value: "G",
  });
  assert.deepEqual(full.nodes.find((n) => n.id === "0:Refund").detail, {
    kind: "donor",
    value: "Refund",
  });
  assert.match(full.nodes.find((n) => n.id === "0:Refund").note, /aggregate/i);
  const grouped = buildSystemFlows(
    input,
    {
      funding: "contributor",
      organization: "organization",
      spending: "function",
      limit: 1,
    },
    describe,
  );
  assert.ok(
    grouped.nodes.find((n) => n.id === "1:remaining").members[0].node.detail,
  );
});
