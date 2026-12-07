import assert from "node:assert/strict";
import { chromium } from "playwright";
import {
  browserOptions,
  chooseYear,
  detailPanel,
  panelYearSelector,
  portalUrl,
  selectedYearLabel,
  urlYear,
  yearSelector,
} from "./helpers.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${portalUrl}/system/contributors/assessments/`, {
    waitUntil: "networkidle",
  });
  const chart = page.getByRole("region", {
    name: "Reported outstanding assessments",
    exact: true,
  });
  await chooseYear(yearSelector(page), "2024");
  const balances = chart.getByRole("list", {
    name: "Reported outstanding balances in 2024",
    exact: true,
  });
  const row = balances.getByRole("button", { name: /^PAHO:/ });
  await row.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await row.click();
  const dialog = detailPanel(page);
  const outstanding = dialog.getByRole("region", {
    name: "Outstanding assessments",
    exact: true,
  });
  await outstanding
    .getByText("Reported outstanding balance", { exact: true })
    .waitFor();
  assert.match(await outstanding.innerText(), /\$50\.6/);
  assert.equal(await selectedYearLabel(panelYearSelector(dialog)), "2024");
  await page.waitForTimeout(400);
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - before) < 4);
  const position = await outstanding.evaluate((el) => {
    const content = el.closest(".sidebar-scroll-content");
    return {
      scroll: content.scrollTop,
      max: content.scrollHeight - content.clientHeight,
      delta:
        el.getBoundingClientRect().top - content.getBoundingClientRect().top,
    };
  });
  assert.ok(position.scroll > 0);
  assert.ok(
    position.delta >= 0 &&
      (position.delta < 55 || Math.abs(position.scroll - position.max) < 3),
  );
  assert.match(page.url(), /\?year=2024#entity=PAHO%40outstanding$/);
  assert.equal(await outstanding.locator("details").getAttribute("open"), null);

  await page.goto(
    `${portalUrl}/system/contributors/assessments/?year=2024#entity=UNCCD`,
    {
      waitUntil: "networkidle",
    },
  );
  await detailPanel(page)
    .getByRole("heading", { name: "UNCCD", exact: true })
    .waitFor();
  await detailPanel(page)
    .getByRole("region", { name: "Outstanding assessments", exact: true })
    .getByText("Reported outstanding balance", { exact: true })
    .waitFor();
  assert.match(page.url(), /\?year=2024#entity=UNCCD$/);

  // A year outside the displayed assessment range must not substitute latest.
  await page.goto(
    `${portalUrl}/system/contributors/assessments/?year=2020#entity=UNCCD`,
    { waitUntil: "networkidle" },
  );
  await page
    .getByRole("status")
    .filter({ hasText: "Assessment data is not available for 2020." })
    .first()
    .waitFor();
  assert.equal(urlYear(page), 2020);
  assert.equal(await selectedYearLabel(yearSelector(page)), "2020 · no data");

  // Directory-only entries and excluded organizations cannot open assessment details.
  for (const entity of ["ACABQ", "IRMCT"]) {
    await page.goto(
      `${portalUrl}/system/contributors/assessments/?year=2024#entity=${entity}`,
      { waitUntil: "networkidle" },
    );
    await page.waitForFunction(() => location.hash === "");
    assert.equal(await detailPanel(page).count(), 0);
  }
  await page.goto(
    `${portalUrl}/system/contributors/assessments/?year=2025#entity=ICAO`,
    { waitUntil: "networkidle" },
  );
  await detailPanel(page)
    .getByRole("region", { name: "Assessments and payments", exact: true })
    .getByText("Paid in 2025 towards 2025", { exact: true })
    .waitFor();
  // Organizations still offers earlier years of expenditure data.
  await page.goto(
    `${portalUrl}/system/organizations/?year=2020#entity=UNICEF`,
    {
      waitUntil: "networkidle",
    },
  );
  await detailPanel(page)
    .getByRole("heading", { name: "UNICEF", exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Outstanding-only organization rows open existing sidebars, retain reporting years and scroll position; directory-only entries remain rejected.",
  );
} finally {
  await browser.close();
}
