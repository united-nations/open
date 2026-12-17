import assert from "node:assert/strict";
import { chromium } from "playwright";
import profiles from "../../config/features.json" with { type: "json" };
import { browserOptions, portalUrl } from "./helpers.mjs";

// Side panel titles: at every width, a title is either one line beside the
// controls, or on its own full-width line below them. It is never squeezed
// into several lines in a column next to the controls, and it never overlaps
// or overflows them. Covers the shared DetailPanel header and the panels
// that draw their own header (PanelTitleRow).
const flags = profiles[process.env.SITE_VARIANT ?? "public"];
const programmeBudget = "/secretariat/programme-budget/#regular-budget=";
const cases = [
  "/system/organizations/#entity=WHO",
  "/system/contributors/#donor=Chad",
  `/system/contributors/#donor=${encodeURIComponent("United Kingdom of Great Britain and Northern Ireland")}`,
  ...(flags.programmeBudget
    ? [
        // Short, two-line and very long titles.
        `${programmeBudget}section-24`,
        `${programmeBudget}section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62`,
        `${programmeBudget}section-8~international-impartial-and-independent-mechanism-to-b7d0815`,
        // No such row: the panel shell with the id as its title.
        `${programmeBudget}no-such-row`,
      ]
    : []),
  ...(flags.peacekeepingBudget
    ? ["/secretariat/peacekeeping-budget/#pko-mission=MINURSO"]
    : []),
];
const widths = [390, 768, 1024, 1280, 1440, 1920];

if (flags.portal) {
  const browser = await chromium.launch(browserOptions);
  try {
    for (const path of cases) {
      for (const width of widths) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          reducedMotion: "reduce",
        });
        await page.goto(portalUrl + path);
        const title = page.locator("[data-detail-drawer] h2").first();
        await title.waitFor();
        await page.waitForLoadState("networkidle");
        const layout = await title.evaluate((h2) => {
          const row = h2.parentElement;
          const controls = [...row.children].find((child) => child !== h2);
          const own = h2.getBoundingClientRect();
          const other = controls.getBoundingClientRect();
          const style = getComputedStyle(h2);
          const height =
            own.height -
            parseFloat(style.paddingTop) -
            parseFloat(style.paddingBottom);
          return {
            lines: Math.round(height / parseFloat(style.lineHeight)),
            beside: own.top < other.bottom - 1 && other.top < own.bottom - 1,
            overlap:
              own.left < other.right - 1 &&
              other.left < own.right - 1 &&
              own.top < other.bottom - 1 &&
              other.top < own.bottom - 1,
            overflow: h2.scrollWidth > h2.clientWidth + 1,
            titleWidth: own.width,
            rowWidth: row.getBoundingClientRect().width,
          };
        });
        const where = `${path} at ${width}px`;
        assert.ok(!layout.overlap, `${where}: title overlaps the controls`);
        assert.ok(!layout.overflow, `${where}: title overflows`);
        if (layout.beside)
          assert.equal(
            layout.lines,
            1,
            `${where}: title wraps beside the controls`,
          );
        else
          assert.ok(
            layout.titleWidth >= layout.rowWidth - 1,
            `${where}: title below the controls is not full width`,
          );
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log("panel title layout ok");
}
