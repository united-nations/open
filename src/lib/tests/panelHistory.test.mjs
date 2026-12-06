import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  closeHistoryAction,
  isPanelHash,
  nextHistoryAction,
  panelHash,
  panelHashValue,
} = await moduleAt("src/lib/panelHistory.ts");

test("opening a panel pushes, so Back closes it", () => {
  assert.equal(nextHistoryAction("", "#entity=WFP"), "push");
  // A plain anchor is not a panel.
  assert.equal(nextHistoryAction("#faq-totals", "#entity=WFP"), "push");
});

test("selecting another item while a panel is open replaces", () => {
  assert.equal(nextHistoryAction("#entity=WFP", "#entity=UNICEF"), "replace");
  // Another panel type, or a year change inside the panel, also replaces.
  assert.equal(nextHistoryAction("#entity=WFP", "#donor=Germany"), "replace");
  assert.equal(
    nextHistoryAction("#fund=ABC00%402023", "#fund=ABC00%402024"),
    "replace",
  );
});

test("the same hash does nothing", () => {
  assert.equal(nextHistoryAction("#entity=WFP", "#entity=WFP"), "none");
});

test("closing goes Back only from an entry the page pushed", () => {
  assert.equal(closeHistoryAction("#entity=WFP", true), "back");
  // Opened from a shared link: there is no entry of ours to go back to.
  assert.equal(closeHistoryAction("#entity=WFP", false), "replace");
  assert.equal(closeHistoryAction("", true), "none");
  assert.equal(closeHistoryAction("#faq-totals", true), "none");
});

test("one open-switch-close cycle leaves the history as it was", () => {
  // Simulate the browser history stack with the policy.
  const stack = [{ hash: "", pushed: false }];
  const current = () => stack.at(-1);
  const open = (hash) => {
    const action = nextHistoryAction(current().hash, hash);
    if (action === "push") stack.push({ hash, pushed: true });
    if (action === "replace") stack[stack.length - 1] = { ...current(), hash };
  };
  const close = () => {
    const action = closeHistoryAction(current().hash, current().pushed);
    if (action === "back") stack.pop();
    if (action === "replace")
      stack[stack.length - 1] = { hash: "", pushed: false };
  };
  open(panelHash("entity", "WFP"));
  open(panelHash("entity", "UNICEF"));
  open(panelHash("entity", "UNDP"));
  assert.equal(stack.length, 2, "one entry for the whole panel visit");
  close();
  assert.deepEqual(stack, [{ hash: "", pushed: false }]);
});

test("panel hashes are parsed and encoded", () => {
  assert.equal(
    panelHash("donor", "Côte d'Ivoire"),
    "#donor=C%C3%B4te%20d'Ivoire",
  );
  assert.equal(
    panelHashValue("#donor=C%C3%B4te%20d'Ivoire", "donor"),
    "Côte d'Ivoire",
  );
  assert.equal(panelHashValue("#donor=X", "entity"), null);
  assert.equal(
    panelHashValue("#personnel=duty%7CKEN%7Call%402024", "personnel"),
    "duty|KEN|all@2024",
  );
  assert.ok(isPanelHash("#regular-budget-contributor=France"));
  assert.ok(!isPanelHash("#main-content"));
  assert.ok(!isPanelHash(""));
});
