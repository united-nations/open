import {
  browserOptions,
  chooseYear,
  detailPanel,
  panelYearSelector,
  portalUrl,
  selectedYearLabel,
  urlYear,
  yearOptions,
  yearSelector,
} from "./helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${portalUrl}/secretariat/programme-budget/`, {
    waitUntil: "networkidle",
  });
  // One year list for all stages; each stage keeps its own years with data.
  const selector = yearSelector(page);
  const stageRadio = (metric) =>
    page.getByRole("radio", { name: new RegExp(`^${metric}( · no data)?$`) });
  assert.deepEqual(
    (await yearOptions(selector)).map((option) => option.label),
    ["2027", "2026", "2025", "2024", "2023", "2022", "2021", "2020", "2019"],
  );
  for (const [metric, min, max] of [
    ["Expenditure", 2019, 2025],
    ["Approved", 2020, 2026],
    ["Proposed", 2021, 2027],
  ]) {
    await stageRadio(metric).check({ force: true });
    await page.waitForFunction(
      (stage) =>
        (new URL(location.href).searchParams.get("stage") ?? "expenditure") ===
        stage,
      metric.toLowerCase(),
    );
    if (min > 2019) {
      // A year without the stage shows the first stage that has figures
      // (here expenditure), with a one-line notice; the URL keeps the stage.
      await chooseYear(selector, String(min - 1));
      assert.equal(
        await page
          .getByRole("radio", { name: "Expenditure", exact: true })
          .isChecked(),
        true,
        `Expenditure shown without ${metric} data for ${min - 1}`,
      );
      assert.equal(
        new URL(page.url()).searchParams.get("stage"),
        metric.toLowerCase(),
      );
      await page
        .getByRole("status")
        .filter({
          hasText: `No ${metric.toLowerCase()} figures for ${min - 1}. Showing expenditure.`,
        })
        .first()
        .waitFor();
    }
    for (const year of [min, max]) {
      await chooseYear(selector, String(year));
      assert.equal(
        await page
          .getByRole("radio", { name: metric, exact: true })
          .isChecked(),
        true,
        `${metric} has data for ${year}`,
      );
    }
  }
  // Proposed 2027. A year without the stage keeps its year and shows a
  // stage that has figures; choosing a stage without figures for the year
  // moves to the nearest year with that stage.
  assert.equal(urlYear(page), 2027);
  await stageRadio("Expenditure").check({ force: true });
  await page.waitForFunction(
    () => new URL(location.href).searchParams.get("year") === "2025",
  );
  await page.goto(
    `${portalUrl}/secretariat/programme-budget/?year=2027&stage=expenditure`,
    { waitUntil: "networkidle" },
  );
  await page
    .getByRole("status")
    .filter({
      hasText:
        "Expenditure figures for 2027 are not yet published. Showing the proposed budget.",
    })
    .waitFor();
  await chooseYear(selector, "2025");
  assert.equal(await selectedYearLabel(selector), "2025");
  await page
    .getByRole("group", { name: "Funding sources", exact: true })
    .getByRole("button", { name: "Extrabudgetary", exact: true })
    .click();
  await page.getByText("$8.4B", { exact: true }).first().waitFor();
  await page.evaluate(() => {
    location.hash = "regular-budget=section-13~international-trade-centre";
  });
  const sidebar = detailPanel(page).filter({
    has: panelYearSelector(page),
  });
  await sidebar.waitFor();
  await sidebar.getByText("$141M", { exact: true }).first().waitFor();
  assert.ok(!(await sidebar.innerText()).includes("$131M"));
  assert.ok((await sidebar.innerText()).includes("CHF 0.7737 per USD"));
  assert.ok((await sidebar.innerText()).includes("2026"));
  const table = sidebar.getByRole("table", {
    name: "Funding-source trend, nominal US dollars",
  });
  await table.waitFor();
  const row2025 = table.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: "2025", exact: true }),
  });
  assert.ok((await row2025.innerText()).includes("$141M"));
  assert.ok((await row2025.innerText()).includes("$164M"));
  assert.equal(await sidebar.getByRole("table").count(), 1);
  const xb = sidebar.getByText("$141M", { exact: true }).first();
  await xb.hover();
  await page
    .getByText(/CHF 109M ÷ 0.7737/)
    .first()
    .waitFor();
  await page
    .getByText(/2026 UN budget rate \(CHF per USD\)/)
    .first()
    .waitFor();
  await sidebar.getByText("$141M", { exact: true }).first().focus();
  await page.keyboard.press("Escape");
  await sidebar.getByText("Source references", { exact: true }).click();
  assert.ok((await sidebar.innerText()).includes("Subtotal, 2"));
  assert.ok((await sidebar.innerText()).includes("A/80/480"));
  await page.waitForTimeout(1800); // Finish chart animation before recording evidence.
  await sidebar.screenshot({ path: "audits/browser/itc-chf-sidebar.png" });
  await sidebar
    .getByRole("button", { name: "Close sidebar", exact: true })
    .click();
  await sidebar.waitFor({ state: "hidden" });
  // The tile and sums use USD; the tooltip preserves the original CHF evidence.
  const itc = page.getByRole("button", { name: "ITC", exact: true }).first();
  await itc.waitFor();
  await itc.hover();
  await page.getByText("$164M", { exact: true }).last().waitFor();
  await page
    .getByText(/CHF 109M ÷ 0.7737/)
    .last()
    .waitFor();
  assert.equal(await page.getByText("$131M", { exact: true }).count(), 0);
  await page.screenshot({ path: "audits/browser/itc-chf-treemap.png" });
  await page
    .getByRole("radio", { name: "Entities", exact: true })
    .check({ force: true });
  await page.getByText("$8.4B", { exact: true }).first().waitFor();
  await page.getByRole("button", { name: "ITC", exact: true }).first().hover();
  await page
    .getByText(/CHF 109M ÷ 0.7737/)
    .last()
    .waitFor();
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("$8.4B", { exact: true }).first().waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Converted totals and controls must fit the mobile viewport",
  );
  await page.screenshot({ path: "audits/browser/itc-usd-mobile.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PPB metric ranges, consistent USD equivalents, CHF evidence and budget-rate citations verified.",
  );
} finally {
  await browser.close();
}
