import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  budgetNoteText,
  budgetNodeDisclosures,
  budgetBreakdownOutcome,
  formatPrintedUsd,
  isPrintedNilNode,
  isPrintedNilFunding,
  activeBudgetOmissions,
  PRINTED_NIL_LABEL,
} = await moduleAt("src/lib/budgetDisclosures.ts");

const files = fs
  .readdirSync("public/data")
  .filter((name) => /^budget-(ppb|pko)-.*\.json$/.test(name));

test("lineage sentences go; reviewed text after them stays", () => {
  assert.equal(
    budgetNoteText(
      "Projection-only budget-unit scope with explicit derivation lineage.",
    ),
    undefined,
  );
  assert.equal(
    budgetNoteText(
      "The printed section total remains authoritative. Printed lower allocations are retained, while any source-control difference is exposed as reconciliation metadata and is not treated as expenditure. Regular budget: the Introduction prints more.",
    ),
    "Regular budget: the Introduction prints more.",
  );
  assert.equal(budgetNoteText("A new note."), "A new note.");
});

test("every PPB/PKO node disclosure reads, and each reviewed record is shown", () => {
  const kinds = {};
  for (const name of files) {
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    for (const node of data.nodes) {
      const items = budgetNodeDisclosures(node);
      for (const item of items) kinds[item.kind] = (kinds[item.kind] ?? 0) + 1;
      if (node.basisNote) assert.ok(items.some((i) => i.kind === "basis"));
      if (node.controlDifference)
        assert.ok(items.some((i) => i.kind === "control"));
      // Owner decision B6: printed subtotals that differ from their rows
      // show the printed value and carry no reader-facing record.
      assert.equal(node.sourceDiscrepancy, undefined, node.id);
      // Every reviewed record also explains itself in words.
      if (node.controlDifference)
        assert.ok(
          items.some((i) => i.kind === "note"),
          node.id,
        );
      for (const item of items)
        if (item.kind === "note")
          assert.doesNotMatch(
            item.text,
            /lineage|generated wrapper|projection/i,
          );
    }
  }
  assert.ok(kinds.basis >= 1 && kinds.control >= 1);
});

test("a malformed disclosure fails loudly", () => {
  const base = {
    id: "x",
    label: "X",
    amount: 10,
    values: { regular_budget: 10 },
  };
  assert.throws(() =>
    budgetNodeDisclosures({
      ...base,
      controlDifference: { control: "A/1", printedAmount: 15, difference: 4 },
    }),
  );
  assert.throws(() =>
    budgetNodeDisclosures({
      ...base,
      basisNote: { text: "t", symbol: "A/1", pdfPage: 0 },
    }),
  );
  const [control] = budgetNodeDisclosures({
    ...base,
    values: {},
    metricValues: { approved: { regular_budget: 10 } },
    controlDifference: { control: "A/1", printedAmount: 15, difference: 5 },
  });
  assert.equal(control.shownAmount, 10);
});

test("a non-zero funding-source difference is never exact", () => {
  assert.equal(budgetBreakdownOutcome(0, false), "exact");
  assert.equal(budgetBreakdownOutcome(100, true), "rounding_difference");
  assert.equal(budgetBreakdownOutcome(-5000, false), "rounding_difference");
  assert.equal(budgetBreakdownOutcome(5001, false), "unreconciled_difference");
  assert.equal(
    budgetBreakdownOutcome(-9000, true),
    "printed_source_discrepancy",
  );
  assert.throws(() => budgetBreakdownOutcome(Number.NaN, false));
});

test("exporter outcomes follow the same rule", () => {
  for (const name of files.filter((f) => f.startsWith("budget-ppb-"))) {
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    for (const node of data.nodes) {
      const record = node.breakdowns?.selected_funding_sources;
      if (!record || record.difference === null) continue;
      if (record.outcome === "printed_source_discrepancy") continue;
      assert.equal(
        budgetBreakdownOutcome(record.difference, false),
        record.outcome,
        `${name} ${node.id}`,
      );
    }
  }
});

test("printed amounts keep every dollar", () => {
  assert.equal(formatPrintedUsd(64331100), "$64,331,100");
  assert.equal(formatPrintedUsd(-861200), "−$861,200");
});

test("a dash printed in the source is nil, not $0", () => {
  const node = {
    id: "n",
    amount: 0,
    values: { regular_budget: 0 },
    printedNil: ["regular_budget"],
  };
  assert.equal(isPrintedNilNode(node), true);
  assert.equal(isPrintedNilFunding(node, "regular_budget"), true);
  assert.equal(PRINTED_NIL_LABEL, "– (nil in the source)");
  // A printed or computed zero is not nil.
  assert.equal(isPrintedNilNode({ ...node, printedNil: undefined }), false);
  // Mixed: one funding source has money.
  const mixed = {
    ...node,
    amount: 5,
    values: { regular_budget: 0, extrabudgetary: 5 },
  };
  assert.equal(isPrintedNilNode(mixed), false);
  assert.equal(isPrintedNilFunding(mixed, "regular_budget"), true);
});

test("every printedNil funding source holds 0 in the export", () => {
  let flagged = 0;
  for (const name of files.filter((f) => f.startsWith("budget-ppb-"))) {
    const data = JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));
    for (const node of data.nodes)
      for (const source of node.printedNil ?? []) {
        flagged += 1;
        assert.equal(node.values[source], 0, `${name} ${node.id} ${source}`);
      }
  }
  assert.ok(flagged > 0);
});

test("omitted entities inside a published node follow that node's funding sources", () => {
  const container = {
    id: "combined",
    values: { regular_budget: 4058800 },
  };
  const omitted = [
    { label: "ECCC", values: {}, includedIn: "combined" },
    { label: "Own XB", values: { extrabudgetary: 5 } },
    { label: "No figures", values: {} },
  ];
  const labels = (sources, nodes = [container]) =>
    activeBudgetOmissions(omitted, new Set(sources), nodes).map(
      (item) => item.label,
    );
  assert.deepEqual(labels(["regular_budget"]), ["ECCC"]);
  assert.deepEqual(
    labels(["regular_budget", "other_assessed", "extrabudgetary"]),
    ["ECCC", "Own XB"],
  );
  // The combined node has no XB value, so it is not drawn for XB only.
  assert.deepEqual(labels(["extrabudgetary"]), ["Own XB"]);
  // A missing node keeps the entry, so the panel fails loudly.
  assert.deepEqual(labels(["extrabudgetary"], []), ["ECCC", "Own XB"]);
  assert.equal(activeBudgetOmissions(undefined, new Set(), []), undefined);
});

test("the 2025 expenditure ECCC and RSCSL entries reach the panel", () => {
  const data = JSON.parse(
    fs.readFileSync("public/data/budget-ppb-expenditure-2025.json"),
  );
  const included = activeBudgetOmissions(
    data.meta.omitted,
    new Set(["regular_budget"]),
    data.nodes,
  ).filter((item) => item.includedIn);
  assert.equal(included.length, 2);
});
