import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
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

const enabled = profiles[process.env.SITE_VARIANT ?? "public"].pooledFunds;
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const errors = [],
    requests = [];
  page.on("pageerror", (error) =>
    errors.push({ url: page.url(), message: error.message }),
  );
  page.on("request", (request) => requests.push(request.url()));
  const response = await page.goto(
    `${portalUrl}/system/pooled-funds/?year=2024`,
    { waitUntil: "networkidle" },
  );
  assert.equal(response.status(), enabled ? 200 : 404);
  if (enabled) {
    await page
      .getByRole("heading", {
        name: "How do pooled funds support humanitarian action?",
        exact: true,
      })
      .waitFor();
    assert.equal(
      await page
        .getByRole("link", { name: "Pooled Funds", exact: true })
        .getAttribute("aria-current"),
      "page",
    );
    assert.equal(
      await page
        .getByRole("link", { name: "OCHA humanitarian funds", exact: true })
        .getAttribute("aria-current"),
      "page",
    );
    assert.equal(await selectedYearLabel(yearSelector(page)), "2024");
    assert.equal(
      await page.locator("select").count(),
      0,
      "Fund controls use the established styled components",
    );
    await page
      .getByRole("group", { name: "OCHA measure" })
      .getByRole("radio", { name: "Contributions received", exact: true })
      .locator("..")
      .hover();
    await page
      .getByRole("tooltip")
      .getByText(/Money paid to OCHA/)
      .waitFor();
    await page.mouse.move(0, 0);
    await page.evaluate(() => window.scrollTo(0, 180));
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => {
      location.hash = "fund=cbpf-afghanistan";
    });
    const dialog = detailPanel(page, {
      name: "Afghanistan",
      exact: true,
    });
    await dialog
      .getByText("Annual financial figures", { exact: true })
      .waitFor();
    assert.match(await dialog.innerText(), /\$74.3M/);
    assert.match(await dialog.innerText(), /\$55.2M/);
    assert.equal(
      await dialog
        .locator("[data-ocha-annual-figures] dd")
        .first()
        .evaluate((el) => getComputedStyle(el).fontSize),
      "14px",
    );
    await dialog
      .getByRole("heading", {
        name: "Grants approved by recipient",
        exact: true,
      })
      .waitFor();
    await dialog
      .getByRole("heading", { name: "Grants approved by sector", exact: true })
      .waitFor();
    await dialog.getByRole("heading", { name: /Projects \(/ }).waitFor();
    assert.equal(await dialog.locator("select").count(), 0);
    await dialog
      .getByRole("button", { name: "Close OCHA fund details" })
      .click();
    assert.ok(
      Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore) < 2,
      "Sidebar preserves page scroll",
    );
    const trend = page.getByRole("group", {
      name: "OCHA fund for trends",
      exact: true,
    });
    await trend
      .getByRole("button", { name: "All OCHA funds", exact: true })
      .press("Enter");
    await page
      .getByPlaceholder("Search...", { exact: true })
      .fill("Afghanistan");
    await page
      .getByRole("button", { name: "Afghanistan (CBPF)", exact: true })
      .press("Enter");
    await trend
      .getByRole("button", { name: "Afghanistan", exact: true })
      .waitFor();
    await page
      .getByRole("group", { name: "OCHA measure" })
      .getByRole("radio", { name: "Contributions received", exact: true })
      .locator("..")
      .click();
    await page
      .getByRole("radio", { name: "List", exact: true })
      .locator("..")
      .click();
    await page
      .getByRole("group", { name: "Ranked chart data", exact: true })
      .waitFor();
    await page.screenshot({
      path: "audits/browser/ocha-funds-list.png",
      fullPage: true,
    });

    // The fund panel follows the page year; its year control changes the page year.
    await page.goto(
      `${portalUrl}/system/pooled-funds/?year=2024#ocha-fund=cerf`,
      {
        waitUntil: "networkidle",
      },
    );
    const cerf = detailPanel(page, {
      name: "Central Emergency Response Fund (CERF)",
      exact: true,
    });
    await cerf
      .getByRole("heading", { name: "Grants approved by country", exact: true })
      .waitFor();
    assert.equal(await selectedYearLabel(yearSelector(page)), "2024");
    assert.equal(await selectedYearLabel(panelYearSelector(cerf)), "2024");
    assert.match(await cerf.innerText(), /\$575M/);
    await page.screenshot({
      path: "audits/browser/ocha-fund-sidebar.png",
      fullPage: true,
    });
    await chooseYear(panelYearSelector(cerf), "2023");
    await cerf
      .getByRole("heading", { name: "Grants approved by country", exact: true })
      .waitFor();
    assert.equal(new URL(page.url()).hash, "#ocha-fund=cerf");
    assert.equal(await selectedYearLabel(yearSelector(page)), "2023");
    await page.goto(
      `${portalUrl}/system/pooled-funds/?year=2018#ocha-fund=cerf`,
      {
        waitUntil: "networkidle",
      },
    );
    await page
      .getByRole("status")
      .filter({
        hasText:
          "OCHA pooled fund data is not available for 2018. It is available for 2019–2025.",
      })
      .first()
      .waitFor();
    const unavailable = detailPanel(page)
      .getByRole("status")
      .filter({ hasText: "OCHA pooled fund data is not available for 2018." });
    await unavailable.waitFor();
    // The notice never changes the year by itself; its buttons do.
    assert.equal(urlYear(page), 2018);
    await unavailable
      .getByRole("button", { name: "Show 2019", exact: true })
      .click();
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get("year") === "2019",
    );
    assert.equal(new URL(page.url()).hash, "#ocha-fund=cerf");
    await page.goto(
      `${portalUrl}/system/pooled-funds/?year=2025#ocha-fund=cbpf-pakistan`,
      { waitUntil: "networkidle" },
    );
    await detailPanel(page, { name: "Pakistan", exact: true })
      .getByText(/historical Pakistan fund resumed/)
      .waitFor();
    assert.ok(
      !requests.some((url) => /ocha-funds-2018/.test(url)),
      "Unavailable years are not fetched",
    );

    for (const [route, hash] of [
      ["contributors", "donor=Norway"],
      ["organizations", "entity=WFP"],
    ]) {
      await page.goto(`${portalUrl}/system/${route}/?year=2024#${hash}`, {
        waitUntil: "networkidle",
      });
      const section = detailPanel(page).locator("[data-ocha-funds-profile]");
      await section
        .getByRole("heading", { name: "OCHA pooled funds", exact: true })
        .waitFor();
      await section
        .getByRole("button")
        .filter({ hasNotText: /^Show (all|more|less)/ })
        .first()
        .click();
      await page.waitForURL(
        /\/system\/pooled-funds\/ocha\/\?year=2024#ocha-fund=/,
      );
      await detailPanel(page).waitFor();
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${portalUrl}/system/pooled-funds/?year=2025`, {
        waitUntil: "networkidle",
      });
      await page
        .getByRole("button", {
          name: /Central Emergency Response Fund \(CERF\)/,
        })
        .first()
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `No horizontal overflow at ${width}`,
      );
      await page.waitForTimeout(900);
      await page.screenshot({
        path: `audits/browser/ocha-funds-${width}.png`,
        fullPage: true,
      });
      await page.goto(
        `${portalUrl}/system/pooled-funds/?year=2025#ocha-fund=cerf`,
        { waitUntil: "networkidle" },
      );
      await detailPanel(page)
        .getByText("Annual financial figures", { exact: true })
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `Sidebar fits at ${width}`,
      );
      if (width === 390)
        await page.screenshot({
          path: "audits/browser/ocha-fund-sidebar-mobile.png",
          fullPage: true,
        });
    }
    await page.goto(`${portalUrl}/about/`, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator("#ocha-pooled-funds-methodology").count(),
      1,
    );
    assert.ok(
      !requests.some((url) => /cbpfapi|cerfgms-webapi/.test(url)),
      "Frontend only uses static exports",
    );
  } else {
    assert.ok(!requests.some((url) => /\/data\/ocha-funds/.test(url)));
    await page.goto(`${portalUrl}/about/`, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator("#ocha-pooled-funds-methodology").count(),
      0,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    `OCHA pooled funds: ${enabled ? "charts, totals, searchable selector, sidebars, profile links, unavailable years and mobile" : "disabled profile"} passed.`,
  );
} finally {
  await browser.close();
}
