// Data downloads: the "Download data" dialog in About the data, and its files.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { moduleAt } from "../../src/lib/tests/moduleAt.mjs";
import { browserOptions, portalUrl } from "./helpers.mjs";

const flags = profiles[process.env.SITE_VARIANT ?? "public"];
const enabled = (route) =>
  Object.entries(profiles.routes).every(
    ([parent, feature]) =>
      !(route === parent || route.startsWith(`${parent}/`)) || flags[feature],
  );
const { DOWNLOAD_PAGES, downloadFiles } = await moduleAt(
  "src/lib/downloads/pages.ts",
);
const withoutDownload = [
  "/system/pooled-funds",
  "/secretariat/peacekeeping-budget/peace-operations",
];

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const index = await (
    await page.request.get(`${portalUrl}/downloads/data/index.json`)
  ).json();
  assert.equal(index.siteVariant, process.env.SITE_VARIANT ?? "public");

  for (const item of DOWNLOAD_PAGES) {
    if (!enabled(item.route)) {
      assert.equal(index.pages[item.route], undefined, item.route);
      continue;
    }
    await page.goto(`${portalUrl}${item.route}/`, {
      waitUntil: "domcontentloaded",
    });
    const trigger = page.locator("[data-download-cta]");
    assert.equal(await trigger.count(), 1, item.route);
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Download data" });
    await dialog.waitFor();
    assert.ok(
      (await dialog.innerText()).includes(item.title),
      `${item.route}: dialog names the page`,
    );
    assert.ok(
      (await dialog.locator("[data-download-source]").count()) >= 1,
      `${item.route}: source link`,
    );
    // Sizes appear when index.json is loaded.
    for (const format of ["xlsx", "csv", "json"]) {
      // A link (with its size) once index.json is loaded.
      const link = dialog.locator(`a[data-download-file="${format}"]`);
      await link.waitFor();
      assert.match(
        await link.getAttribute("aria-label"),
        /^Download .+ file, \d+(\.\d)? (KB|MB)$/,
      );
      const href = await link.getAttribute("href");
      assert.equal(
        href,
        downloadFiles(item)[format],
        `${item.route} ${format}`,
      );
      const response = await page.request.get(`${portalUrl}${href}`);
      assert.equal(response.status(), 200, `${item.route} ${format}`);
      const body = await response.body();
      assert.equal(body.length, index.pages[item.route][format]);
      if (format === "json") {
        const data = JSON.parse(body.toString("utf8"));
        for (const table of Object.values(data.tables))
          assert.ok(Array.isArray(table.columns) && Array.isArray(table.rows));
        const headings = data.metadata.sections.map(({ heading }) => heading);
        for (const heading of ["Disclaimer", "Source", "How to cite"])
          assert.ok(headings.includes(heading), `${item.route}: ${heading}`);
      } else {
        assert.equal(body.subarray(0, 2).toString(), "PK", `${item.route} zip`);
      }
    }
    // Keyboard: Escape closes, focus returns to the button.
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.equal(
      await trigger.evaluate((node) => node === document.activeElement),
      true,
      `${item.route}: focus returns`,
    );
  }

  for (const route of withoutDownload) {
    if (!enabled(route)) continue;
    await page.goto(`${portalUrl}${route}/`, { waitUntil: "domcontentloaded" });
    assert.equal(await page.locator("[data-download-cta]").count(), 0, route);
  }

  // Narrow screens: the dialog fits the viewport.
  const narrow = await browser.newPage({
    viewport: { width: 375, height: 740 },
  });
  const first = DOWNLOAD_PAGES.find(({ route }) => enabled(route));
  if (first) {
    await narrow.goto(`${portalUrl}${first.route}/`, {
      waitUntil: "domcontentloaded",
    });
    await narrow.locator("[data-download-cta]").click();
    const box = await narrow
      .getByRole("dialog", { name: "Download data" })
      .boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 375, "dialog fits 375 px");
    assert.ok(box.y >= 0 && box.y + box.height <= 740, "dialog fits 740 px");
  }

  assert.deepEqual(errors, []);
  console.log("Downloads: dialog and files OK");
} finally {
  await browser.close();
}
