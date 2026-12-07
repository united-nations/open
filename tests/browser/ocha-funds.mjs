import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { browserOptions, portalUrl } from "./helpers.mjs";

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
    `${portalUrl}/system/pooled-funds/ocha/?year=2024`,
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
    assert.equal(
      await page
        .getByRole("slider", { includeHidden: true })
        .getAttribute("aria-valuenow"),
      "2024",
    );
    assert.equal(
      await page
        .locator('select:not([aria-label="Select year from list"])')
        .count(),
      0,
      "Fund controls use the established styled components",
    );
    await page
      .getByRole("radio", { name: "Paid contributions", exact: true })
      .locator("..")
      .hover();
    await page
      .getByRole("tooltip")
      .getByText(/Money paid to OCHA/)
      .waitFor();
    await page.mouse.move(0, 0);
    await page
      .getByRole("searchbox", { name: "Search OCHA pooled funds" })
      .fill("Afghanistan");
    await page.evaluate(() => window.scrollTo(0, 180));
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await page
      .getByRole("button", { name: /Afghanistan/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog", {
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
      .getByRole("heading", { name: "Allocations by recipient", exact: true })
      .waitFor();
    await dialog
      .getByRole("heading", { name: "Allocations by sector", exact: true })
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
      .getByRole("radio", { name: "Paid contributions", exact: true })
      .locator("..")
      .click();
    await page
      .getByRole("searchbox", { name: "Search OCHA pooled funds" })
      .fill("");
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

    await page.goto(
      `${portalUrl}/system/pooled-funds/ocha/?year=2023#fund=cerf%402024`,
      { waitUntil: "networkidle" },
    );
    const cerf = page.getByRole("dialog", {
      name: "Central Emergency Response Fund (CERF)",
      exact: true,
    });
    await cerf
      .getByRole("heading", { name: "Allocations by country", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("slider", { includeHidden: true })
        .getAttribute("aria-valuenow"),
      "2023",
    );
    assert.match(await cerf.innerText(), /\$575M/);
    await page.screenshot({
      path: "audits/browser/ocha-fund-sidebar.png",
      fullPage: true,
    });
    await page.goto(
      `${portalUrl}/system/pooled-funds/ocha/?year=2018#fund=cerf%402018`,
      { waitUntil: "networkidle" },
    );
    await page
      .getByText("OCHA data is unavailable for 2018.", { exact: true })
      .waitFor();
    await page
      .getByRole("dialog")
      .getByText(/no reported observation for 2018/)
      .waitFor();
    await page.goto(
      `${portalUrl}/system/pooled-funds/ocha/?year=2025#fund=cbpf-pakistan%402025`,
      { waitUntil: "networkidle" },
    );
    await page
      .getByRole("dialog", { name: "Pakistan", exact: true })
      .getByText(/historical Pakistan fund resumed/)
      .waitFor();
    assert.ok(
      !requests.some((url) => /ocha-funds-2018/.test(url)),
      "Unavailable years are not fetched",
    );

    for (const [route, hash] of [
      ["contributors", "donor=Norway"],
      ["organizations", "entity=WFP%402024"],
    ]) {
      await page.goto(`${portalUrl}/system/${route}/?year=2024#${hash}`, {
        waitUntil: "networkidle",
      });
      const section = page
        .getByRole("dialog")
        .locator("[data-ocha-funds-profile]");
      await section
        .getByRole("heading", { name: "OCHA pooled funds", exact: true })
        .waitFor();
      await section
        .getByRole("heading", { name: "Funds", exact: true })
        .waitFor();
      await section.getByRole("button").first().click();
      await page.waitForURL(/\/system\/pooled-funds\/ocha\/\?year=2024#fund=/);
      await page.getByRole("dialog").waitFor();
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${portalUrl}/system/pooled-funds/ocha/?year=2025`, {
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
        `${portalUrl}/system/pooled-funds/ocha/?year=2025#fund=cerf%402025`,
        { waitUntil: "networkidle" },
      );
      await page
        .getByRole("dialog")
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
