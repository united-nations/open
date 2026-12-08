import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { FIGURE_TERMS, FIGURE_TERMS_FAQ, figureTerm } = await moduleAt(
  "src/lib/figureTerms.ts",
);
const { DATASETS } = await moduleAt("content/datasets.ts");

test("the three figure names are the chip labels", () => {
  assert.deepEqual(
    FIGURE_TERMS.map((term) => term.label),
    ["Accounts", "Expenditure", "Budget report"],
  );
  for (const term of FIGURE_TERMS) {
    assert.equal(DATASETS[term.dataset].label, term.label);
    // One short line beside the chip; the table rows stay compact.
    assert.ok(term.definition.length <= 50, term.definition);
    assert.ok(term.counts.length <= 120, term.counts);
    assert.doesNotMatch(
      `${term.definition} ${term.counts} ${term.source}`,
      /spending/i,
    );
  }
  assert.equal(figureTerm("trust-funds"), undefined);
});

test("the comparison links to a current public FAQ item", () => {
  const notes = JSON.parse(
    fs.readFileSync("src/lib/notes/generated/notes.json", "utf8"),
  );
  const note = notes[FIGURE_TERMS_FAQ];
  assert.ok(note, FIGURE_TERMS_FAQ);
  assert.equal(note.kind, "faq");
});
