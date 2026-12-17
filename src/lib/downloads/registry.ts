/**
 * Table builders for each download page. Build step only: it reads all years
 * of the page's data. See scripts/build-downloads.mjs.
 */
import {
  ASSESSMENTS_PAGE_FOOTER,
  cebPageFooter,
  secretariatPageFooter,
  type PageFooter,
} from "@/lib/pageFooters";
import { DOWNLOAD_PAGES } from "@/lib/downloads/pages";
import { SECRETARIAT_BUILDERS } from "@/lib/downloads/secretariat";
import { SYSTEM_BUILDERS } from "@/lib/downloads/system";
import type { DownloadBuilder } from "@/lib/downloads/types";

const FOOTERS: Record<string, () => PageFooter> = {
  "/system/organizations": () =>
    cebPageFooter("organizations", { financialOnly: true }),
  "/system/contributors": () =>
    cebPageFooter("contributors", { financialOnly: true }),
  "/system/contributors/assessments": () => ASSESSMENTS_PAGE_FOOTER,
  "/system/locations": () =>
    cebPageFooter("locations", { financialOnly: true }),
  "/system/functions": () =>
    cebPageFooter("functions", { financialOnly: true }),
  "/system/goals": () => cebPageFooter("goals", { financialOnly: true }),
  "/secretariat": () => secretariatPageFooter("overview"),
  "/secretariat/programme-budget": () =>
    secretariatPageFooter("programme-budget"),
  "/secretariat/programme-budget/contributors": () =>
    secretariatPageFooter("programme-budget-contributors"),
  "/secretariat/peacekeeping-budget": () =>
    secretariatPageFooter("peacekeeping-budget"),
  "/secretariat/peacekeeping-budget/contributors": () =>
    secretariatPageFooter("peacekeeping-contributors"),
  "/secretariat/trust-funds": () => secretariatPageFooter("trust-funds"),
  "/secretariat/trust-funds/contributors": () =>
    secretariatPageFooter("trust-fund-contributors", {
      separateEntityRows: false,
    }),
};

export function downloadFooter(route: string): PageFooter {
  const footer = FOOTERS[route];
  if (!footer) throw new Error(`No page footer for download ${route}`);
  return footer();
}

export function downloadBuilder(route: string): DownloadBuilder {
  const builder = [...SYSTEM_BUILDERS, ...SECRETARIAT_BUILDERS].find(
    (item) => item.route === route,
  );
  if (!builder) throw new Error(`No table builder for download ${route}`);
  return builder;
}

/** Every page in DOWNLOAD_PAGES has a footer and a builder. */
export function checkRegistry() {
  for (const { route } of DOWNLOAD_PAGES) {
    downloadFooter(route);
    downloadBuilder(route);
  }
}
