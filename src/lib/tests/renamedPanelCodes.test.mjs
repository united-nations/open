// Old panel links with the code DCO open the resident coordinator system
// (RCS), and other links stay as they are.
import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { renamePanelHash, renamePanelHashScript } = await moduleAt(
  "src/lib/renamedPanelCodes.ts",
);

test("old DCO panel links open RCS", () => {
  assert.equal(
    renamePanelHash("#secretariat-entity=DCO"),
    "#secretariat-entity=RCS",
  );
  assert.equal(
    renamePanelHash("#trust-fund=trust-fund-entity%3ADCO"),
    "#trust-fund=trust-fund-entity%3ARCS",
  );
  assert.equal(
    renamePanelHash("#trust-fund=trust-fund-entity:DCO:fund:DSA"),
    "#trust-fund=trust-fund-entity:RCS:fund:DSA",
  );
});

test("other links do not change", () => {
  for (const hash of [
    "",
    "#secretariat-entity=DESA",
    "#secretariat-entity=DCOX",
    "#entity=DCO",
    "#trust-fund=trust-fund-entity%3ADCOX",
  ])
    assert.equal(renamePanelHash(hash), hash);
});

test("the inline script is valid JavaScript", () => {
  assert.doesNotThrow(() => new Function(renamePanelHashScript));
});
