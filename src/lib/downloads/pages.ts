/**
 * The data pages that have a download. Light: the page interface imports this
 * file. The table builders are in registry.ts (build step only).
 */
export interface DownloadPage {
  route: string;
  /** File name stem: open-un_<slug>.xlsx, open-un_<slug>_csv.zip, open-un_<slug>.json */
  slug: string;
  title: string;
  /** Shown in the download dialog: what the files do not contain. */
  note?: string;
}

const page = (route: string, title: string, note?: string): DownloadPage => ({
  route,
  slug: route.replace(/^\//, "").replaceAll("/", "_"),
  title,
  ...(note ? { note } : {}),
});

export const DOWNLOAD_PAGES: readonly DownloadPage[] = [
  page(
    "/system/organizations",
    "UN System organizations: revenue and expenditure",
  ),
  page(
    "/system/contributors",
    "UN System contributors: revenue by contributor",
  ),
  page("/system/contributors/assessments", "UN System assessed contributions"),
  page("/system/locations", "UN System expenditure by location"),
  page("/system/functions", "UN System expenditure by function"),
  page(
    "/system/goals",
    "UN System expenditure by Sustainable Development Goal",
  ),
  page("/secretariat", "UN Secretariat expenditure overview"),
  page(
    "/secretariat/programme-budget",
    "UN Secretariat programme budget",
    "The files follow the structure of the budget documents: parts, sections and budget units. The “By entity” view on the page is Open UN’s own regrouping of these figures, and the files don’t include it.",
  ),
  page(
    "/secretariat/programme-budget/contributors",
    "UN regular budget: assessments and payments",
  ),
  page("/secretariat/peacekeeping-budget", "UN peacekeeping budget"),
  page(
    "/secretariat/peacekeeping-budget/contributors",
    "UN peacekeeping assessments",
  ),
  page("/secretariat/trust-funds", "UN Secretariat trust funds: expenses"),
  page(
    "/secretariat/trust-funds/contributors",
    "UN Secretariat trust funds: contributions",
  ),
];

export const DOWNLOADS_PATH = "/downloads/data";

export function downloadPage(route: string): DownloadPage | undefined {
  const path = route.replace(/\/+$/, "") || "/";
  return DOWNLOAD_PAGES.find((item) => item.route === path);
}

export function downloadFiles(page: DownloadPage) {
  const stem = `${DOWNLOADS_PATH}/open-un_${page.slug}`;
  return {
    xlsx: `${stem}.xlsx`,
    csv: `${stem}_csv.zip`,
    json: `${stem}.json`,
  };
}

/** Written by scripts/build-downloads.mjs to public/downloads/data/index.json. */
export interface DownloadIndex {
  siteVariant: string;
  generatedAt: string;
  pages: Record<
    string,
    {
      xlsx: number;
      csv: number;
      json: number;
      /** The years of the file, for example "2011–2025". */
      coverage: string | null;
      rows: number;
    }
  >;
}
