import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import {
  browserOptions,
  chooseRegions,
  portalUrl,
  selectedYearLabel,
  yearSelector,
} from "./helpers.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${portalUrl}/system/locations/`, {
    waitUntil: "networkidle",
  });
  const levels = page.getByRole("group", { name: "Reporting level" });
  assert.equal(await levels.locator("[data-map-legend-circle]").count(), 4);
  await page
    .getByRole("radio", { name: "Chart", exact: true })
    .locator("..")
    .click();
  assert.equal(await levels.getByRole("button").count(), 4);
  assert.equal(await levels.locator("[data-map-legend-circle]").count(), 0);
  assert.equal(
    await page.getByText("Grouped by region", { exact: true }).count(),
    0,
  );
  const year = await selectedYearLabel(yearSelector(page));
  const records = JSON.parse(
    fs.readFileSync(`public/data/geographic-expenses-${year}.json`, "utf8"),
  );
  const totalBefore = await page
    .getByText("Total", { exact: true })
    .first()
    .locator("..")
    .innerText();
  const tile = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .and(page.locator("[aria-describedby]"));
  const description = async (name) => {
    await tile(name).waitFor();
    const id = await tile(name).getAttribute("aria-describedby");
    return page.locator(`[id="${id}"]`).innerText();
  };
  assert.match(await description("South Sudan"), /Africa › Eastern Africa/);
  assert.match(await description("Nigeria"), /Africa › Western Africa/);
  assert.match(await description("Africa"), /Africa › Regional expenditure/);
  await page.screenshot({
    path: "audits/browser/locations-subregions.png",
    fullPage: true,
  });
  // Tiny records can have subpixel area in the full chart, but subgrouping
  // must not lose them: every positive record keeps a tile.
  for (const name of new Set(
    records.filter((row) => row.total > 0).map((row) => row.name),
  )) {
    assert.equal(
      await tile(name).count(),
      records.filter((row) => row.total > 0 && row.name === name).length,
      name,
    );
  }
  const global = levels.getByRole("button", { name: "Global", exact: true });
  await global.click();
  await tile("Global").waitFor({ state: "detached" });
  await page
    .getByRole("radio", { name: "Map", exact: true })
    .locator("..")
    .click();
  assert.equal(
    await levels
      .getByRole("button", { name: "Global", exact: true })
      .getAttribute("aria-pressed"),
    "false",
  );
  await levels.getByRole("button", { name: "Global", exact: true }).click();
  await page
    .getByRole("radio", { name: "Chart", exact: true })
    .locator("..")
    .click();
  assert.equal(await global.getAttribute("aria-pressed"), "true");
  assert.equal(
    await page
      .getByText("Total", { exact: true })
      .first()
      .locator("..")
      .innerText(),
    totalBefore,
  );
  // The Region filter keeps the countries of the selected M49 regions.
  await chooseRegions(page.locator("main"), ["Americas"]);
  await page
    .getByRole("button", { name: "Nigeria", exact: true })
    .waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Haiti", exact: true }).waitFor();
  await page.getByText("Total in selected regions", { exact: true }).waitFor();
  await chooseRegions(page.locator("main"), []);
  await page.getByRole("button", { name: "Nigeria", exact: true }).waitFor();
  await page.screenshot({
    path: "audits/browser/locations-subregions.png",
    fullPage: true,
  });
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Locations: neutral chart filters, nested subregions, preserved records/totals, cross-view selection and Region filter pass",
  );
} finally {
  await browser.close();
}
