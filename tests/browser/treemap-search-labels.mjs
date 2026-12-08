import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { browserOptions, chooseRegions, portalUrl } from "./helpers.mjs";

const flags = profiles[process.env.SITE_VARIANT ?? "public"];
// Charts of countries or Member States with a Region filter (chart
// free-text search was removed; other charts have no filter of this kind).
const views = [
  { route: "/system/locations/", chartToggle: true },
  ...(flags.programmeBudget
    ? [
        {
          route: "/secretariat/programme-budget/contributors/",
          scope: "#regular-budget-contributors",
        },
        ...(flags.regularBudgetOutstanding
          ? [
              {
                route: "/secretariat/programme-budget/contributors/",
                scope: "#regular-budget-outstanding",
              },
            ]
          : []),
      ]
    : []),
  ...(flags.peacekeepingBudget
    ? [
        // Oceania leaves no newly labelled tile here: Australia and New
        // Zealand were labelled already and the rest stay tiny.
        {
          route: "/secretariat/peacekeeping-budget/contributors/",
          region: "Africa",
        },
      ]
    : []),
];

// Check the printed name, not the accessible description: tiny tiles retain
// screen-reader text even when their visual labels have been omitted.
function printedNameFits(tile) {
  const name = tile.getAttribute("aria-label");
  const bounds = tile.getBoundingClientRect();
  return [...tile.querySelectorAll("span")].some((element) => {
    if (element.textContent.trim() !== name) return false;
    if (element.closest(".sr-only")) return false;
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return (
      style.visibility === "visible" &&
      style.display !== "none" &&
      box.width > 0 &&
      box.height > 0 &&
      box.left >= bounds.left - 1 &&
      box.right <= bounds.right + 1 &&
      box.top >= bounds.top - 1 &&
      box.bottom <= bounds.bottom + 1
    );
  });
}

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const view of views) {
    await page.goto(`${portalUrl}${view.route}`, { waitUntil: "networkidle" });
    if (view.chartToggle) {
      await page
        .getByRole("radio", { name: "Chart", exact: true })
        .locator("..")
        .click();
    }
    const scope = view.scope ? page.locator(view.scope) : page;
    const filterScope = view.scope ? scope : page.locator("main");
    const tileSelector =
      "button[aria-describedby]" +
      (view.scope === "#regular-budget-contributors"
        ? ":not(#regular-budget-outstanding *)"
        : "");
    const tiles = scope.locator(tileSelector);
    await tiles.first().waitFor();
    await page.waitForTimeout(650); // Allow the initial layout transition to settle.
    const count = await tiles.count();
    const unlabelled = await tiles.evaluateAll((elements) =>
      elements
        .filter((element) => !element.querySelector(".font-semibold"))
        .map((element) => element.getAttribute("aria-label")),
    );
    assert.ok(
      unlabelled.length,
      `${view.route}: starts with unlabelled tiny tiles`,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await chooseRegions(filterScope, [view.region ?? "Oceania"]);
      await page.waitForTimeout(650);
      const filteredCount = await tiles.count();
      assert.ok(
        filteredCount > 0 && filteredCount < count,
        `${view.route}: the Region filter filters the chart`,
      );
      const names = await tiles.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("aria-label")),
      );
      const revealed = names.filter((name) => unlabelled.includes(name));
      assert.ok(
        revealed.length,
        `${view.route}: the filter keeps tiles that were too small for a label`,
      );
      // At least one tile that had no room for its name now prints it.
      await page.waitForFunction(
        ({ selector, names, fits }) => {
          const printedNameFits = new Function(`return ${fits}`)();
          return [...document.querySelectorAll(selector)].some(
            (tile) =>
              names.includes(tile.getAttribute("aria-label")) &&
              printedNameFits(tile),
          );
        },
        {
          selector: `${view.scope ?? ""} ${tileSelector}`,
          names: revealed,
          fits: printedNameFits.toString(),
        },
        { timeout: 10000 },
      );
      await page.setViewportSize({ width: 1440, height: 1000 });
      await chooseRegions(filterScope, []);
      await page.waitForFunction(
        ({ selector, count }) =>
          document.querySelectorAll(selector).length === count,
        { selector: `${view.scope ?? ""} ${tileSelector}`, count },
      );
      await page.waitForTimeout(650);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    console.log(
      `${view.route}${view.scope ?? ""}: tiny tile labels return after a Region filter on desktop and mobile`,
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
