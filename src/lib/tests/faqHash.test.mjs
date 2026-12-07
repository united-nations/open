import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { faqIdFromHash } = await moduleAt("src/lib/notes/faqHash.ts");

test("a #faq-<id> hash names its question", () => {
  assert.equal(faqIdFromHash("#faq-total-un-cost"), "total-un-cost");
  assert.equal(faqIdFromHash("#questions"), null);
  assert.equal(faqIdFromHash(""), null);
});
