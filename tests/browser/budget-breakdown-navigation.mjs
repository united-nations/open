import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { browserOptions, portalUrl } from "./helpers.mjs";

// Budget panel breakdown: the chevron opens the parts of a row in place; the
// row itself is a link to the item's own panel. After the step, focus is in
// the new panel, the path line leads up, and the back button returns to the
// same row, with the rows that were open still open.
const flags = profiles[process.env.SITE_VARIANT ?? "public"];
const eca = "section-18~economic-commission-for-africa";

async function panelTitle(drawer) {
  return (await drawer.locator("h2").first().innerText()).trim();
}

async function focusInPanel(page) {
  return page.evaluate(() =>
    Boolean(
      document.activeElement?.closest("[data-detail-drawer]") &&
      document.activeElement !== document.body,
    ),
  );
}

async function check(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  try {
    await page.goto(
      `${portalUrl}/secretariat/programme-budget/#regular-budget=${eca}`,
      { waitUntil: "domcontentloaded" },
    );
    const drawer = page.locator("[data-detail-drawer]").first();
    const toggle = drawer.getByRole("button", {
      name: "Parts of Programme of work",
      exact: true,
    });
    await toggle.waitFor({ timeout: 120_000 });
    assert.equal(await panelTitle(drawer), "Economic Commission for Africa");
    // Rows without parts have no chevron, and there is no info icon.
    assert.equal(
      await drawer.getByRole("button", { name: /^Parts of / }).count(),
      1,
    );
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    await drawer.getByText("10 subprogrammes", { exact: true }).waitFor();

    const row = drawer.getByRole("link", { name: /^Data and statistics\b/ });
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await row.click();
    await drawer
      .locator("h2", { hasText: "Data and statistics" })
      .waitFor({ timeout: 60_000 });
    const panel = page.locator("[data-detail-drawer]").first();
    assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
    await page.waitForFunction(
      () => document.activeElement?.closest("[data-detail-drawer]") !== null,
    );
    assert.ok(await focusInPanel(page), "focus moves into the new panel");
    const place = panel.getByRole("navigation", {
      name: "Place in the budget",
    });
    assert.deepEqual(await place.getByRole("link").allInnerTexts(), [
      "Economic Commission for Africa",
      "Programme of work",
    ]);
    const back = panel.getByRole("button", {
      name: "Back to Economic Commission for Africa",
    });
    await back.waitFor();

    // Back: the same row has focus, and its parent row is still open.
    await back.click();
    await page
      .locator("[data-detail-drawer] h2", {
        hasText: "Economic Commission for Africa",
      })
      .waitFor();
    await page.waitForFunction(() =>
      document.activeElement?.textContent?.startsWith("Data and statistics"),
    );
    const again = page.locator("[data-detail-drawer]").first();
    assert.equal(
      await again
        .getByRole("button", { name: "Parts of Programme of work" })
        .getAttribute("aria-expanded"),
      "true",
    );

    // Keyboard: Enter on the focused row opens it.
    await page.keyboard.press("Enter");
    await page
      .locator("[data-detail-drawer] h2", { hasText: "Data and statistics" })
      .waitFor();

    // Up: the path link opens the holder and does not add a back step.
    await page
      .locator("[data-detail-drawer]")
      .first()
      .getByRole("link", { name: "Programme of work", exact: true })
      .click();
    await page
      .locator("[data-detail-drawer] h2", { hasText: "Programme of work" })
      .waitFor();
    const holder = page.locator("[data-detail-drawer]").first();
    await holder
      .getByRole("button", { name: "Back to Economic Commission for Africa" })
      .waitFor();
    await holder
      .getByRole("link", { name: "Economic Commission for Africa" })
      .click();
    await page
      .locator("[data-detail-drawer] h2", {
        hasText: "Economic Commission for Africa",
      })
      .waitFor();
    assert.equal(
      await page
        .locator("[data-detail-drawer]")
        .first()
        .getByRole("button", { name: /^Back to (?!chart$)/ })
        .count(),
      0,
      "a step up to where the reader came from ends the trail",
    );
  } finally {
    await page.close();
  }
}

if (flags.portal && flags.programmeBudget) {
  const browser = await chromium.launch(browserOptions);
  try {
    for (const width of [1440, 390]) await check(browser, width);
  } finally {
    await browser.close();
  }
}

console.log("budget breakdown navigation ok");
