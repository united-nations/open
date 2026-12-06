import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { buildPpbSearchIndex, ppbTileMatches, ppbMatchCounts, ppbSectionLabel } =
  await moduleAt("src/lib/ppbSearch.ts");

const data = JSON.parse(
  fs.readFileSync("public/data/budget-ppb-expenditure-2024.json", "utf8"),
);
const index = buildPpbSearchIndex(data.nodes, (part) => part.label);
const section25 = data.nodes.find((node) => node.id === "section-25");
const label25 = ppbSectionLabel(section25);

test("the Sections view finds a section by its entity", () => {
  // The section tile is labelled with the section name, not "UNHCR".
  assert.ok(
    ppbTileMatches(index, "section", section25.label, label25, "", "UNHCR"),
  );
  assert.ok(
    ppbTileMatches(
      index,
      "section",
      section25.label,
      label25,
      "",
      "high commissioner",
    ),
  );
});

test("the Entities view finds an entity by its section", () => {
  assert.ok(ppbTileMatches(index, "entity", "UNHCR", label25, "", "refugees"));
  assert.ok(
    ppbTileMatches(
      index,
      "entity",
      "UNHCR",
      label25,
      "",
      "Office of the United Nations High",
    ),
  );
  assert.ok(!ppbTileMatches(index, "entity", "UNHCR", label25, "", "UNRWA"));
});

test("an entity view tile matches only its own unit names", () => {
  const multi = [...index.entries()].find(
    ([, entry]) => entry.entities.size > 1,
  );
  assert.ok(multi, "a section with several units");
  const [label, entry] = multi;
  const [first, second] = [...entry.entities.keys()];
  assert.ok(ppbTileMatches(index, "entity", first, label, "", first));
  if (!entry.entities.get(first).includes(second.toLocaleLowerCase()))
    assert.ok(!ppbTileMatches(index, "entity", first, label, "", second));
  // The same name finds the whole section in the Sections view.
  assert.ok(ppbTileMatches(index, "section", "x", label, "", second));
});

test("counts give both views, for the switch hint", () => {
  assert.deepEqual(ppbMatchCounts(index, ""), { section: 0, entity: 0 });
  const unhcr = ppbMatchCounts(index, "UNHCR");
  assert.ok(unhcr.section >= 1 && unhcr.entity >= 1);
  const none = ppbMatchCounts(index, "zzzz-no-match");
  assert.deepEqual(none, { section: 0, entity: 0 });
});
