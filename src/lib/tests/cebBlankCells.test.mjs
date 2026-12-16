import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { blankSourceCellsNote } = await moduleAt("src/lib/contributors.ts");
const read = (name) =>
  JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));

test("blank CEB cells give a partial note; no flag gives none", () => {
  assert.equal(blankSourceCellsNote(undefined, undefined, "x"), undefined);
  assert.equal(
    blankSourceCellsNote(true, { WFP: 1 }, "this amount"),
    "Partial: the CEB source leaves 1 cell blank behind this amount (WFP: 1). Blank cells are unknown, not zero.",
  );
  assert.match(
    blankSourceCellsNote(true, 3, "it"),
    /3 cells blank behind it\./,
  );
  assert.throws(() => blankSourceCellsNote(true, undefined, "x"));
  assert.throws(() => blankSourceCellsNote(false, { A: 1 }, "x"));
  assert.throws(() => blankSourceCellsNote(true, { A: 0 }, "x"));
});

test("every partial flag in the CEB files makes a note", () => {
  let notes = 0;
  for (const name of fs.readdirSync("public/data")) {
    if (/^donors-\d{4}\.json$/.test(name))
      for (const [donor, row] of Object.entries(read(name)))
        if (row.partial) {
          assert.ok(
            blankSourceCellsNote(row.partial, row.missingSourceCells, donor),
          );
          notes++;
        }
    if (/^entity-revenue-\d{4}\.json$/.test(name))
      for (const entity of Object.values(read(name))) {
        if (entity.partialControls) {
          assert.ok(blankSourceCellsNote(true, entity.partialControls, "x"));
          notes++;
        }
        for (const row of entity.by_donor)
          if (row.partial) {
            assert.ok(
              blankSourceCellsNote(row.partial, row.missingSourceCells, "x"),
            );
            notes++;
          }
      }
  }
  assert.ok(notes > 0);
});
