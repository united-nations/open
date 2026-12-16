import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { nextPanelTrail, panelTrailBack, PANEL_TRAIL_MAX } = await moduleAt(
  "src/lib/panelTrail.ts",
);

const path = "/system/organizations/";
const write = (trail, current, next, inPanel = true, title = "T") =>
  nextPanelTrail(trail, { current, next, inPanel, title, path });

test("a link inside a panel records the panel that is left", () => {
  const trail = write([], "#entity=UNDP", "#country=UKR", true, "UNDP");
  assert.deepEqual(trail, [{ hash: "#entity=UNDP", title: "UNDP", path }]);
  assert.equal(panelTrailBack(trail, path).title, "UNDP");
  assert.equal(panelTrailBack(trail, "/system/goals/"), null);
});

test("a selection outside a panel, or a first open, starts anew", () => {
  const trail = write([], "#entity=UNDP", "#country=UKR");
  assert.deepEqual(write(trail, "#country=UKR", "#entity=WFP", false), []);
  assert.deepEqual(write(trail, "", "#entity=WFP"), []);
});

test("steps within one panel kind are not recorded", () => {
  const trail = write([], "#entity=UNDP", "#trust-fund=A");
  assert.equal(write(trail, "#trust-fund=A", "#trust-fund=B"), trail);
  assert.equal(write(trail, "#trust-fund=A", "#trust-fund=A"), trail);
});

test("the trail is capped", () => {
  let trail = [];
  for (let index = 0; index < PANEL_TRAIL_MAX + 5; index += 1)
    trail = write(trail, `#entity=E${index}`, `#country=C${index}`);
  assert.equal(trail.length, PANEL_TRAIL_MAX);
  assert.equal(trail.at(-1).hash, `#entity=E${PANEL_TRAIL_MAX + 4}`);
});
