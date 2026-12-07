import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import {
  browserOptions,
  detailPanel,
  portalUrl,
  selectedYearLabel,
  urlYear,
  yearSelector,
} from "./helpers.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage();
  const errors = [];
  const missing = [];
  const results = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() === 404 && /\/data\/.*\.json/.test(response.url()))
      missing.push(response.url());
  });
  for (const route of ["organizations", "contributors", "locations"]) {
    await page.goto(`${portalUrl}/system/${route}/`, {
      waitUntil: "networkidle",
    });
    assert.equal(await selectedYearLabel(yearSelector(page)), "2025");
    assert.equal(urlYear(page), null);
    results.push(`${route}: defaults to 2025`);
  }
  await page.getByRole("button", { name: "All entities", exact: true }).click();
  const entitySearch = page.getByPlaceholder("Search...", { exact: true });
  await entitySearch.fill("OOSA");
  await page.getByText("No results found", { exact: true }).waitFor();
  await entitySearch.fill("UNICEF");
  await page.getByText("UNICEF", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  results.push(
    "Locations: directory-only entities excluded; CEB entities retained",
  );

  const metadataRoute = "**/data/entities.json";
  await page.route(metadataRoute, async (route) => {
    const response = await route.fetch();
    const entities = await response.json();
    await route.fulfill({
      response,
      json: entities.filter((entity) => entity.entity !== "UNICEF"),
    });
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "All entities", exact: true }).click();
  await entitySearch.fill("UNICEF");
  await page.getByText("UNICEF", { exact: true }).waitFor();
  await page.getByText("Uncategorized", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.unroute(metadataRoute);
  results.push(
    "Locations: CEB entities without Airtable metadata remain selectable",
  );
  await page.goto(`${portalUrl}/system/organizations/#entity=UNICEF`, {
    waitUntil: "networkidle",
  });
  const dialog = detailPanel(page).first();
  await dialog.waitFor();
  await page.waitForTimeout(300);
  assert.match(
    await dialog.innerText(),
    /SDG expenditure breakdown unavailable for 2025/,
  );
  results.push(
    "2025 entity: SDGs unavailable without requesting nonexistent file",
  );
  await page.goto(`${portalUrl}/system/organizations/#entity=ITC`, {
    waitUntil: "networkidle",
  });
  await dialog.waitFor();
  await page.waitForTimeout(300);
  assert.match(await dialog.innerText(), /did not submit data for 2025/);
  assert.match(await dialog.innerText(), /Total expenditure\s+Unavailable/);
  results.push("ITC: non-reporting disclosed as unavailable");
  await page.goto(`${portalUrl}/system/organizations/#entity=OOSA`, {
    waitUntil: "networkidle",
  });
  await page.waitForFunction(() => window.location.hash === "");
  assert.equal(await detailPanel(page).count(), 0);
  results.push("Organizations: directory-only deep links rejected");
  await page.goto(`${portalUrl}/system/goals/`, { waitUntil: "networkidle" });
  assert.equal(await selectedYearLabel(yearSelector(page)), "2025");
  assert.equal(
    await page
      .getByRole("status")
      .filter({ hasText: "not available for" })
      .count(),
    0,
  );
  results.push("Goals: defaults to 2025 with data");
  await page.goto(`${portalUrl}/system/locations/#country=HTI`, {
    waitUntil: "networkidle",
  });
  await dialog.waitFor();
  await page.waitForTimeout(300);
  assert.match(await dialog.innerText(), /Data only available for 2024/);
  results.push("2025 country: independent UNINFO period preserved");
  assert.deepEqual(missing, []);
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    "audits/browser/ceb-refresh.json",
    JSON.stringify({ results, errors, missing }, null, 2),
  );
  console.log(results);
} finally {
  await browser.close();
}
