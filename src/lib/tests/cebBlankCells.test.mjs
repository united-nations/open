import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const read = (name) =>
  JSON.parse(fs.readFileSync(`public/data/${name}`, "utf8"));

// Blank CEB cells stay unknown, not zero: the exports keep the partial flags
// with their counts. The panels show no note on them (owner decision, round 5).
const counted = (cells) =>
  typeof cells === "number"
    ? cells
    : Object.values(cells ?? {}).reduce((sum, n) => sum + n, 0);

test("every partial flag in the CEB files has its blank-cell count", () => {
  let flags = 0;
  for (const name of fs.readdirSync("public/data")) {
    if (/^donors-\d{4}\.json$/.test(name))
      for (const [donor, row] of Object.entries(read(name)))
        if (row.partial || row.missingSourceCells) {
          assert.ok(row.partial && counted(row.missingSourceCells) > 0, donor);
          flags++;
        }
    if (/^entity-revenue-\d{4}\.json$/.test(name))
      for (const entity of Object.values(read(name))) {
        if (entity.partialControls) {
          assert.ok(counted(entity.partialControls) > 0, name);
          flags++;
        }
        for (const row of entity.by_donor)
          if (row.partial || row.missingSourceCells) {
            assert.ok(row.partial && counted(row.missingSourceCells) > 0);
            flags++;
          }
      }
  }
  assert.ok(flags > 0);
});
