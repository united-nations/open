// A tab click between two pages with different default years (or budget
// stages) shows the same year and data as a fresh load of the target URL.
import {
  browserOptions,
  portalUrl,
  selectedYearLabel,
  yearSelector,
} from "./helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(browserOptions);
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

/** Year data files (`name-YYYY.json`) that the page requests from now on. */
function recordYearFiles() {
  const files = new Set();
  const listener = (request) => {
    const match = /\/data\/([a-z-]+-\d{4})\.json$/.exec(
      new URL(request.url()).pathname,
    );
    if (match) files.add(match[1]);
  };
  page.on("request", listener);
  return () => {
    page.off("request", listener);
    return [...files].sort();
  };
}

async function settle() {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
}

/** What the reader sees: the selected year, the year files and the main text. */
async function view() {
  return {
    year: await selectedYearLabel(yearSelector(page)),
    text: (await page.locator("main").innerText()).replace(/\s+/g, " "),
  };
}

const cases = [
  ["/secretariat/programme-budget/contributors/", "Overview", "/secretariat/"],
  [
    "/secretariat/peacekeeping-budget/",
    "Contributors",
    "/secretariat/peacekeeping-budget/contributors/",
  ],
  [
    "/secretariat/programme-budget/",
    "Contributors",
    "/secretariat/programme-budget/contributors/",
  ],
];

for (const [start, tab, target] of cases) {
  await page.goto(`${portalUrl}${start}`);
  await settle();
  const stop = recordYearFiles();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: tab, exact: true })
    .first()
    .click();
  await page.waitForURL((url) => url.pathname === target);
  await settle();
  const clientFiles = stop();
  const client = await view();

  const stopFresh = recordYearFiles();
  await page.goto(`${portalUrl}${target}`);
  await settle();
  const freshFiles = stopFresh();
  const fresh = await view();

  assert.equal(
    client.year,
    fresh.year,
    `${start} → ${tab}: the year selector shows the target's own default`,
  );
  for (const file of clientFiles)
    assert.ok(
      freshFiles.includes(file),
      `${start} → ${tab}: ${file} is not loaded by a fresh load of ${target} (${freshFiles})`,
    );
  assert.equal(
    client.text,
    fresh.text,
    `${start} → ${tab}: the page text agrees with a fresh load`,
  );
}

assert.deepEqual(errors, []);
await browser.close();
console.log("Tab default years: PASS");
