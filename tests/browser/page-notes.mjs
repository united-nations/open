import { createRequire } from "node:module";
import { moduleAt } from "../../src/lib/tests/moduleAt.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { browserOptions, detailPanel, portalUrl } from "./helpers.mjs";
import profiles from "../../config/features.json" with { type: "json" };
import manifest from "../../public/data/manifest.json" with { type: "json" };
const flags = profiles[process.env.SITE_VARIANT ?? "public"];
const read = (filename) =>
  JSON.parse(fs.readFileSync(`public/data/${filename}.json`, "utf8"));
const require = createRequire(import.meta.url);
const browser = await chromium.launch(browserOptions);
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  page.on("pageerror", (error) => errors.push(error.message));
  const routes = [
    "/system/organizations/",
    "/system/contributors/",
    "/system/locations/",
    "/system/functions/",
    "/system/goals/",
    "/secretariat/",
    ...(flags.programmeBudget
      ? [
          "/secretariat/programme-budget/",
          "/secretariat/programme-budget/contributors/",
        ]
      : []),
    ...(flags.peacekeepingBudget
      ? [
          "/secretariat/peacekeeping-budget/",
          "/secretariat/peacekeeping-budget/contributors/",
        ]
      : []),
    ...(flags.trustFunds
      ? ["/secretariat/trust-funds/", "/secretariat/trust-funds/contributors/"]
      : []),
    ...(flags.peaceOperations
      ? ["/secretariat/peacekeeping-budget/peace-operations/"]
      : []),
  ];
  for (const route of routes) {
    await page.goto(portalUrl + route, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator("[data-chart-source-notes]").count(),
      0,
      route,
    );
    assert.equal(
      await page.getByText("Data for selected year", { exact: true }).count(),
      0,
      route,
    );
    assert.equal(
      await page.getByText("Show negative amounts", { exact: true }).count(),
      0,
      route,
    );
    assert.equal(
      await page.getByText("Show reported amounts", { exact: true }).count(),
      0,
      route,
    );
    assert.equal(
      await page.locator("[data-assessment-discrepancy]").count(),
      0,
      route,
    );
    if (route === "/secretariat/trust-funds/") {
      assert.equal(
        await page
          .getByText("Funds with zero or negative expenditure", { exact: true })
          .count(),
        0,
      );
    }
    if (
      route === "/secretariat/peacekeeping-budget/" ||
      route === "/secretariat/peacekeeping-budget/peace-operations/"
    ) {
      const notes = page.locator("[data-map-notes]");
      await notes.waitFor();
      const disclaimer = notes.locator("[data-map-boundary-disclaimer]");
      assert.equal(await disclaimer.getAttribute("open"), null);
      assert.equal(
        await notes.evaluate((node) => Boolean(node.closest(".text-gray-500"))),
        true,
      );
      const boundaryText = disclaimer.getByText(
        /The boundaries and names shown/,
      );
      assert.equal(await boundaryText.isVisible(), false);
      const toggle = disclaimer.locator("summary");
      await toggle.press("Enter");
      assert.equal(await boundaryText.isVisible(), true);
      assert.match(
        await boundaryText.innerText(),
        /Falkland Islands \(Malvinas\)/,
      );
      await toggle.click();
      await boundaryText.waitFor({ state: "hidden" });
      if (route === "/secretariat/peacekeeping-budget/")
        assert.doesNotMatch(
          await notes.innerText(),
          /envoy|Syria|Yemen|Geneva|Amman|Nairobi/,
        );
      else
        assert.match(
          await notes.innerText(),
          /envoy for Syria works from Geneva/,
        );
      const map = page.locator("[data-financial-map]").first();
      const mapBounds = await map.boundingBox();
      const notesBounds = await notes.boundingBox();
      assert.ok(
        mapBounds &&
          notesBounds &&
          notesBounds.y >= mapBounds.y + mapBounds.height - 1,
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      );
      assert.equal(await notes.isVisible(), true);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
  }
  if (flags.regularBudgetOutstanding) {
    await page.goto(
      `${portalUrl}/about/#secretariat-programme-budget-contributors`,
      {
        waitUntil: "networkidle",
      },
    );
    await page
      .locator("#secretariat-programme-budget-contributors")
      .getByRole("link", { name: "financial situation presentations" })
      .waitFor();
  }
  if (flags.programmeBudget) {
    const year = manifest.regularBudgetContributors.default;
    const data = read(`regular-budget-contributors-${year}`);
    const discrepancy = data.meta.amount_reconciliation.discrepancies[0];
    assert.ok(discrepancy);
    await page.goto(
      `${portalUrl}/secretariat/programme-budget/contributors/?year=${year}#regular-budget-contributor=${encodeURIComponent(discrepancy.name)}`,
      { waitUntil: "networkidle" },
    );
    const dialog = detailPanel(page);
    await dialog.waitFor();
    const note = dialog.locator("[data-assessment-discrepancy]");
    await note.waitFor();
    assert.match(await note.innerText(), /assessment circular reports/);
    assert.match(await note.innerText(), /honour roll reports/);
    const { formatBudget } = await moduleAt(
      require.resolve("@un-eosg/ui/format-budget"),
    );
    for (const amount of [
      discrepancy.assessment_document_amount,
      discrepancy.honour_roll_amount,
    ]) {
      assert.ok((await note.innerText()).includes(formatBudget(amount)));
    }
    assert.equal(
      await page.locator("[data-assessment-discrepancy]").count(),
      1,
    );
    await page
      .getByRole("button", { name: "Close contributor details", exact: true })
      .click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await page.locator("[data-assessment-discrepancy]").count(),
      0,
    );
    const other = data.contributors.find(
      (member) =>
        !data.meta.amount_reconciliation.discrepancies.some(
          (item) => item.name === member.name,
        ),
    );
    await page.goto(
      `${portalUrl}/secretariat/programme-budget/contributors/#regular-budget-contributor=${encodeURIComponent(other.name)}`,
      { waitUntil: "networkidle" },
    );
    await dialog.waitFor();
    assert.equal(
      await dialog.locator("[data-assessment-discrepancy]").count(),
      0,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Page notes: clean footers, the 2021 outstanding balance note, plain map notes, nonpositive-fund navigation and Member State discrepancy isolation passed.",
  );
} finally {
  await browser.close();
}
