import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";
import notes from "../notes/generated/notes.json" with { type: "json" };

const { FAQ_ALIASES, faqIdFromHash } = await moduleAt(
  "src/lib/notes/faqAliases.ts",
);

test("old FAQ anchors resolve to the current questions", () => {
  assert.equal(
    faqIdFromHash("#faq-chart-source-labels"),
    "secretariat-three-totals",
  );
  assert.equal(
    faqIdFromHash("#faq-overhead-and-staff"),
    "functions-and-overhead",
  );
  assert.equal(faqIdFromHash("#faq-total-un-cost"), "total-un-cost");
  assert.equal(faqIdFromHash("#questions"), null);
  assert.equal(faqIdFromHash(""), null);
});

test("every alias points to a published FAQ and is not one itself", () => {
  for (const [old, current] of Object.entries(FAQ_ALIASES)) {
    assert.equal(notes[current]?.kind, "faq", `${old} -> ${current}`);
    assert.ok(!(old in notes) || notes[old].kind !== "faq", old);
  }
});
