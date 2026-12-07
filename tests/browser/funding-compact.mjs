import assert from "node:assert/strict";
import { chromium } from "playwright";
import { browserOptions, portalUrl } from "./helpers.mjs";
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${portalUrl}/system/funding-compact/`, { waitUntil: "networkidle" });
  await page.getByText("Showing 31 of 31 numerical measures").waitFor();
  assert.equal(await page.locator("h1").count(), 1);
  assert.equal(await page.locator("article").count(), 31);
  const core = page.locator("#core-share");
  assert.match(await core.innerText(), /11.8%[\s\S]*11.6%[\s\S]*30%/);
  assert.match(await core.locator('svg[role="img"]').getAttribute("aria-label"), /2027.*2024.*2028/);
  await core.locator("summary").click();
  assert.match(await core.locator("table").innerText(), /2023\s+13%\s+2025/);
  await page.getByRole("radio", { name: "CEB", exact: true }).locator("..").click();
  assert.equal(await page.locator("article").count(), 7);
  await page.getByRole("radio", { name: "UN entities", exact: true }).locator("..").click();
  assert.equal(await page.locator("article").count(), 1);
  assert.equal(await page.locator("article").getAttribute("id"), "non-member-state-share");
  await page.getByRole("radio", { name: "All commitments", exact: true }).locator("..").click();
  await page.getByRole("radio", { name: "All sources", exact: true }).locator("..").click();
  await page.getByRole("searchbox", { name: "Search Funding Compact indicators" }).fill("levy");
  assert.equal(await page.locator("article").count(), 2);
  await page.locator("#levy-compliance summary").click();
  assert.match(await page.locator("#levy-compliance table").innerText(), /2024\s+41%/);
  assert.match(await page.locator("#levy-compliance").innerText(), /52%/);
  await page.getByRole("searchbox", { name: "Search Funding Compact indicators" }).fill("no such indicator");
  await page.getByText("No indicators match these filters.", { exact: false }).waitFor();
  await page.getByRole("searchbox", { name: "Search Funding Compact indicators" }).fill("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "audits/browser/funding-compact-desktop.png", fullPage: false });
  await core.screenshot({ path: "audits/browser/funding-compact-card-desktop.png" });
  await page.locator("#core-growth summary").click();
  assert.match(await page.locator("#core-growth").innerText(), /2022 versus 2021/);
  assert.doesNotMatch(await page.locator("#core-growth table").innerText(), /2022 versus 2021/);
  assert.match(await page.locator("#rc-funding-gap svg").getAttribute("aria-label"), /Target \$0m in 2025/);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `No overflow at ${width}px`);
    if (width === 390) {
      await page.screenshot({ path: "audits/browser/funding-compact-mobile.png", fullPage: false });
      await core.screenshot({ path: "audits/browser/funding-compact-card-mobile.png" });
    }
  }
  await page.goto(`${portalUrl}/about/#funding-compact-methodology`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Funding Compact", exact: true }).waitFor();
  // Failed static fetches must provide a retry that can recover.
  let fail = true;
  await page.route("**/data/funding-compact.json", (route) => fail ? route.fulfill({ status: 503, body: "Unavailable" }) : route.continue());
  await page.goto(`${portalUrl}/system/funding-compact/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Try again", exact: true }).waitFor();
  fail = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await page.getByText("Showing 31 of 31 numerical measures").waitFor();
  assert.deepEqual(errors, []);
  console.log("Funding Compact: values, filters, dates, revisions, mobile layout and retry passed.");
} finally {
  await browser.close();
}
