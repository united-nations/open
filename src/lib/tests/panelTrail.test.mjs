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
  assert.deepEqual(trail, [
    { hash: "#entity=UNDP", title: "UNDP", path, search: "" },
  ]);
  assert.equal(panelTrailBack(trail).title, "UNDP");
});

test("a link to a panel on another page keeps the trail and its query", () => {
  const first = nextPanelTrail([], {
    current: "#donor=Germany",
    next: "#entity=UNDP",
    inPanel: true,
    title: "Germany",
    path,
    search: "?year=2024",
  });
  const across = nextPanelTrail(first, {
    current: "#entity=UNDP",
    next: "#regular-budget=UNDP",
    inPanel: true,
    title: "UNDP",
    path,
  });
  const further = nextPanelTrail(across, {
    current: "#regular-budget=UNDP",
    next: "#trust-fund=A",
    inPanel: true,
    title: "Budget",
    path: "/secretariat/programme-budget/",
  });
  assert.equal(further.length, 3);
  assert.deepEqual(further[0], {
    hash: "#donor=Germany",
    title: "Germany",
    path,
    search: "?year=2024",
  });
  assert.equal(panelTrailBack(further).path, "/secretariat/programme-budget/");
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

test("a step down to a part of the open item is recorded", () => {
  const trail = write([], "#regular-budget=ECA", "#regular-budget=ECA~pow");
  assert.deepEqual(trail, []);
  const down = nextPanelTrail([], {
    current: "#regular-budget=ECA",
    next: "#regular-budget=ECA~pow",
    inPanel: true,
    title: "ECA",
    path,
    step: "down",
  });
  assert.deepEqual(down, [
    { hash: "#regular-budget=ECA", title: "ECA", path, search: "" },
  ]);
});

test("a step up cuts the trail back and records nothing", () => {
  const trail = [
    { hash: "#entity=UNDP", title: "UNDP", path, search: "" },
    { hash: "#regular-budget=ECA", title: "ECA", path, search: "" },
    {
      hash: "#regular-budget=ECA~pow",
      title: "Programme of work",
      path,
      search: "",
    },
  ];
  const up = (next) =>
    nextPanelTrail(trail, {
      current: "#regular-budget=ECA~pow~stats",
      next,
      inPanel: true,
      title: "Statistics",
      path,
      step: "up",
    });
  assert.deepEqual(up("#regular-budget=ECA"), trail.slice(0, 1));
  assert.deepEqual(up("#regular-budget=ECA~pow"), trail.slice(0, 2));
  // An item that the reader did not come from leaves the trail as it is.
  assert.equal(up("#regular-budget=OTHER"), trail);
});
