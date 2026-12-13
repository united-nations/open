/**
 * The README of a download: the same sections in README.txt (CSV ZIP), the
 * About sheet (Excel) and `metadata` (JSON).
 */
import { DISCLAIMER_PARAGRAPHS, UN_TERMS_OF_USE } from "@/lib/disclaimer";
import { getNote } from "@/lib/notes/public";
import { PAGE_SOURCES } from "@/lib/pageSourceLinks";
import type { PageFooter } from "@/lib/pageFooters";
import type { DownloadPage } from "@/lib/downloads/pages";
import { ROW_TYPES, type SourceDate, type Table } from "@/lib/downloads/types";

export const SITE_URL = "https://open.un.org";

export interface ReadmeSection {
  heading: string;
  paragraphs: string[];
}

export interface Readme {
  title: string;
  pageUrl: string;
  generatedAt: string;
  sections: ReadmeSection[];
}

export function buildReadme({
  page,
  footer,
  notes,
  tables,
  coverage,
  sourceDates,
  generatedAt,
}: {
  page: DownloadPage;
  /** The years of the file, for example "2011–2025" or "2022/23–2026/27". */
  coverage: string | null;
  footer: PageFooter;
  notes: readonly string[];
  tables: readonly Table[];
  sourceDates: readonly SourceDate[];
  generatedAt: string;
}): Readme {
  const pageUrl = `${SITE_URL}${page.route}/`;
  const rowTypes = new Set(
    tables.flatMap(({ rows }) =>
      rows.map((row) => row.row_type).filter((value) => value !== undefined),
    ),
  );
  const sections: ReadmeSection[] = [
    {
      heading: "About this file",
      paragraphs: [
        `Open UN data download: ${page.title}.`,
        `The figures that the Open UN page ${pageUrl} shows, for all its years, in a different format.`,
        ...(coverage ? [`Years: ${coverage}.`] : []),
        `Made on ${generatedAt.slice(0, 10)}.`,
      ],
    },
    {
      heading: "Disclaimer",
      paragraphs: [
        ...DISCLAIMER_PARAGRAPHS,
        ...(footer.extracted ? [getNote("extraction-notice").short] : []),
        `See the ${UN_TERMS_OF_USE.label}: ${UN_TERMS_OF_USE.href}`,
      ],
    },
    {
      heading: "Source",
      paragraphs: [
        footer.credit,
        ...footer.explore.map(
          ({ source, label }) => `${label}: ${PAGE_SOURCES[source].href}`,
        ),
        ...sourceDates.map(({ label, value }) => `${label}: ${value}`),
        "For authoritative figures, use the source.",
      ],
    },
    {
      heading: "How to cite",
      paragraphs: [
        `For example: “[Source], via Open UN (${pageUrl}), accessed [date].”`,
      ],
    },
    {
      heading: "How to read the data",
      paragraphs: [
        ...footer.bullets,
        ...notes,
        "A missing figure is an empty cell (CSV, Excel) or null (JSON). It does not mean zero.",
        "Negative amounts are kept with their sign, as the source reports them.",
        "Amounts are rounded to the cent. Totals that you calculate can differ from the page by rounding.",
        "Do not add figures from different tables or different files: they can count the same money more than once.",
      ],
    },
    ...(rowTypes.size
      ? [
          {
            heading: "Row types (column row_type)",
            paragraphs: Object.entries(ROW_TYPES)
              .filter(([key]) => rowTypes.has(key))
              .map(([key, text]) => `${key}: ${text}`),
          },
        ]
      : []),
    {
      heading: "Tables",
      paragraphs: tables.map(
        ({ name, description, rows }) =>
          `${name} (${rows.length.toLocaleString("en-US")} rows): ${description}`,
      ),
    },
    ...tables.map((table) => ({
      heading: `Columns of ${table.name}`,
      paragraphs: table.columns.map(
        ({ key, description }) => `${key}: ${description}`,
      ),
    })),
  ];
  return { title: page.title, pageUrl, generatedAt, sections };
}

/** Plain text, wrapped at 80 characters. */
export function readmeText(readme: Readme): string {
  const wrap = (text: string, indent = "") => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      if (line && (indent + line + " " + word).length > 80) {
        lines.push(indent + line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(indent + line);
    return lines.join("\n");
  };
  const parts = [readme.title.toUpperCase(), readme.pageUrl, ""];
  for (const section of readme.sections) {
    parts.push(section.heading, "-".repeat(section.heading.length));
    for (const paragraph of section.paragraphs) parts.push(wrap(paragraph), "");
  }
  return parts.join("\n").trimEnd() + "\n";
}
