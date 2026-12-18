// Data downloads: for each data page in src/lib/downloads/pages.ts whose route
// the build profile enables, write Excel, CSV (ZIP with README.txt) and JSON
// to public/downloads/data/, plus index.json (sizes, years, profile).
//
//   SITE_VARIANT=public node scripts/build-downloads.mjs
//   SITE_VARIANT=public node scripts/build-downloads.mjs --only /secretariat
//
// Runs before `next build`, so the static export copies the files to out/.
// The table builders are the page's own src/lib code; see
// docs/plans/data-downloads.md.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { strToU8, zipSync } from "fflate";
import { assertNoRepositoryLink } from "./repository-links.mjs";

const variant = process.env.SITE_VARIANT ?? "public";
if (!["landing", "public", "extended"].includes(variant))
  throw new Error(`Invalid SITE_VARIANT: ${variant}`);
// src/lib/featureFlags.ts reads this when it is first imported.
process.env.NEXT_PUBLIC_SITE_VARIANT = variant;

const { moduleAt } = await import("../src/lib/tests/moduleAt.mjs");
const lib = (file) => moduleAt(`src/lib/${file}`);
const { DOWNLOAD_PAGES, DOWNLOADS_PATH, downloadFiles } =
  await lib("downloads/pages.ts");
const { downloadBuilder, downloadFooter, checkRegistry } = await lib(
  "downloads/registry.ts",
);
const { buildReadme, readmeText } = await lib("downloads/readme.ts");
const { isRouteEnabled } = await lib("navigation.ts");

const onlyIndex = process.argv.indexOf("--only");
const only = onlyIndex > 0 ? process.argv[onlyIndex + 1] : null;
if (!only) checkRegistry();

const OUT = path.resolve("public" + DOWNLOADS_PATH);
// A full run replaces every file; --only keeps the other pages' files.
if (!only) fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const generatedAt = new Date().toISOString();

function reader() {
  const files = new Map();
  return {
    files,
    json(file) {
      const full = path.resolve("public/data", file);
      if (!full.startsWith(path.resolve("public/data") + path.sep))
        throw new Error(`Not a data file: ${file}`);
      const text = fs.readFileSync(full, "utf8");
      files.set(file, crypto.createHash("sha256").update(text).digest("hex"));
      return JSON.parse(text);
    },
  };
}

function checkTable(table) {
  if (!/^[a-z][a-z0-9_]{0,30}$/.test(table.name))
    throw new Error(`Invalid table name: ${table.name}`);
  const keys = table.columns.map(({ key }) => key);
  if (new Set(keys).size !== keys.length)
    throw new Error(`${table.name}: duplicate column`);
  for (const key of keys)
    if (!/^[a-z][a-z0-9_]*$/.test(key) || /spending/.test(key))
      throw new Error(`${table.name}: invalid column name ${key}`);
  const types = Object.fromEntries(table.columns.map((c) => [c.key, c.type]));
  table.rows.forEach((row, index) => {
    for (const key of Object.keys(row))
      if (!(key in types))
        throw new Error(`${table.name} row ${index}: unknown column ${key}`);
    for (const key of keys) {
      const value = row[key];
      if (value === undefined)
        throw new Error(
          `${table.name} row ${index}: no value for ${key} (use null)`,
        );
      if (value === null) continue;
      const numeric = [
        "year",
        "integer",
        "number",
        "usd",
        "chf",
        "percent_points",
      ];
      if (numeric.includes(types[key]) && !Number.isFinite(value))
        throw new Error(
          `${table.name} row ${index}: ${key} is not a number: ${value}`,
        );
      if (types[key] === "boolean" && typeof value !== "boolean")
        throw new Error(`${table.name} row ${index}: ${key} is not true/false`);
      if (["text", "date"].includes(types[key]) && typeof value !== "string")
        throw new Error(`${table.name} row ${index}: ${key} is not text`);
    }
  });
}

// ---- CSV ----------------------------------------------------------------
const csvCell = (value) => {
  if (value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const csv = (table) =>
  "﻿" +
  [
    table.columns.map(({ key }) => key).join(","),
    ...table.rows.map((row) =>
      table.columns.map(({ key }) => csvCell(row[key])).join(","),
    ),
  ].join("\r\n") +
  "\r\n";

// ---- Excel --------------------------------------------------------------
const UN_BLUE = "FF009EDB";
const FORMATS = {
  year: "0",
  integer: "0",
  number: "General",
  usd: "#,##0",
  chf: "#,##0",
  percent_points: "0.000",
  rate: "0.0000",
  date: "yyyy-mm-dd",
};
// An ISO date (2026-12-09) as an Excel date, so that date filters work.
const excelValue = (type, value) =>
  type === "date" &&
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : value;

async function excel(readme, tables) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Open UN";
  workbook.title = readme.title;
  workbook.created = new Date(readme.generatedAt);

  const about = workbook.addWorksheet("About", {
    views: [{ showGridLines: false }],
  });
  about.getColumn(1).width = 110;
  const title = about.addRow([readme.title]);
  title.font = { bold: true, size: 16 };
  about.addRow([readme.pageUrl]).getCell(1).value = {
    text: readme.pageUrl,
    hyperlink: readme.pageUrl,
  };
  about.lastRow.font = { color: { argb: UN_BLUE }, underline: true };
  for (const section of readme.sections) {
    about.addRow([]);
    const heading = about.addRow([section.heading]);
    heading.font = { bold: true, size: 12, color: { argb: UN_BLUE } };
    for (const paragraph of section.paragraphs) {
      const row = about.addRow([paragraph]);
      row.alignment = { wrapText: true, vertical: "top" };
      // "Label: https://…": the whole cell links to the address.
      const url = paragraph.match(/(https?:\/\/\S+)$/)?.[1];
      if (url) {
        row.getCell(1).value = { text: paragraph, hyperlink: url };
        row.font = { color: { argb: UN_BLUE }, underline: true };
      }
      // Excel does not size wrapped rows by itself.
      row.height = Math.max(15, Math.ceil(paragraph.length / 110) * 15);
    }
  }

  for (const table of tables) {
    const sheet = workbook.addWorksheet(table.name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    table.columns.forEach((column, index) => {
      const values = table.rows
        .slice(0, 5000)
        .map((row) => row[column.key])
        .filter((value) => value !== null);
      const width = Math.max(
        column.key.length + 4,
        ...values.map((value) =>
          typeof value === "number"
            ? Math.round(value).toLocaleString("en-US").length + 2
            : String(value).length + 1,
        ),
      );
      const sheetColumn = sheet.getColumn(index + 1);
      sheetColumn.width = Math.min(50, width);
      if (FORMATS[column.type]) sheetColumn.numFmt = FORMATS[column.type];
    });
    sheet.addTable({
      name: table.name,
      ref: "A1",
      headerRow: true,
      style: { theme: "TableStyleLight9", showRowStripes: true },
      columns: table.columns.map(({ key }) => ({
        name: key,
        filterButton: true,
      })),
      rows: table.rows.length
        ? table.rows.map((row) =>
            table.columns.map(({ key, type }) => excelValue(type, row[key])),
          )
        : [table.columns.map(() => null)],
    });
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

// ---- JSON ---------------------------------------------------------------
const jsonFile = (readme, tables) =>
  JSON.stringify({
    metadata: {
      title: readme.title,
      page_url: readme.pageUrl,
      generated_at: readme.generatedAt,
      sections: readme.sections.filter(
        ({ heading }) => !heading.startsWith("Columns of "),
      ),
      tables: Object.fromEntries(
        tables.map(({ name, description, columns }) => [
          name,
          {
            description,
            columns: columns.map(({ key, type, description }) => ({
              name: key,
              type,
              description,
            })),
          },
        ]),
      ),
      table_layout:
        "Each table has “columns” (the column names) and “rows” (one array per row, in column order). In pandas: pd.DataFrame(table['rows'], columns=table['columns']).",
    },
    // Columns once, then each row as an array in column order: one object
    // per row repeats every key and makes the files 2–3 times larger.
    // pandas: pd.DataFrame(t["rows"], columns=t["columns"]).
    tables: Object.fromEntries(
      tables.map(({ name, columns, rows }) => [
        name,
        {
          columns: columns.map(({ key }) => key),
          rows: rows.map((row) => columns.map(({ key }) => row[key])),
        },
      ]),
    ),
  }) + "\n";

// ---- Pages --------------------------------------------------------------
const index = { siteVariant: variant, generatedAt, pages: {} };
const indexFile = path.join(OUT, "index.json");
if (only && fs.existsSync(indexFile)) {
  const previous = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  if (previous.siteVariant !== variant)
    throw new Error(
      `The other downloads are for ${previous.siteVariant}; run without --only`,
    );
  index.pages = previous.pages;
}
for (const page of DOWNLOAD_PAGES) {
  if (only && page.route !== only) continue;
  if (!isRouteEnabled(page.route)) {
    console.log(`Downloads: skip ${page.route} (${variant}).`);
    continue;
  }
  const started = Date.now();
  const builder = downloadBuilder(page.route);
  const read = reader();
  const built = builder.build(read);
  const { tables, sourceDates } = built;
  if (!tables.length) throw new Error(`${page.route}: no tables`);
  tables.forEach(checkTable);
  const inputs = Object.fromEntries([...read.files].sort());
  const version = crypto
    .createHash("sha256")
    .update(JSON.stringify(inputs))
    .digest("hex")
    .slice(0, 12);
  const years = tables
    .flatMap((table) =>
      table.columns
        .filter(({ type }) => type === "year")
        .flatMap(({ key }) => table.rows.map((row) => row[key])),
    )
    .filter((value) => value !== null);
  const first = years.length ? years.reduce((a, b) => Math.min(a, b)) : null;
  const last = years.length ? years.reduce((a, b) => Math.max(a, b)) : null;
  const coverage =
    built.coverage ??
    (first === null ? null : first === last ? `${first}` : `${first}–${last}`);
  const readme = buildReadme({
    page,
    footer: downloadFooter(page.route),
    notes: builder.notes,
    tables,
    coverage,
    sourceDates: [
      ...sourceDates,
      {
        label: "Data version",
        value: version,
      },
    ],
    generatedAt,
  });
  for (const section of readme.sections)
    for (const text of [section.heading, ...section.paragraphs])
      if (/\bspending\b|workbook/i.test(text))
        throw new Error(
          `${page.route}: README text says “spending” or “workbook”: ${text}`,
        );

  // ZIP and Excel are compressed, so the served-file check cannot read them:
  // check their text here.
  const readmeBody = readmeText(readme);
  assertNoRepositoryLink(readmeBody, `${page.route} README`);
  const csvTexts = tables.map((table) => {
    const text = csv(table);
    assertNoRepositoryLink(text, `${page.route} ${table.name}.csv`);
    return [table.name, text];
  });

  const files = downloadFiles(page);
  const write = (file, data) => {
    const full = path.resolve("public" + file);
    fs.writeFileSync(full, data);
    return fs.statSync(full).size;
  };
  const stem = `open-un_${page.slug}`;
  const zip = zipSync(
    {
      [`${stem}/README.txt`]: strToU8(readmeBody),
      ...Object.fromEntries(
        csvTexts.map(([name, text]) => [`${stem}/${name}.csv`, strToU8(text)]),
      ),
    },
    { level: 9, mtime: new Date(generatedAt) },
  );
  index.pages[page.route] = {
    xlsx: write(files.xlsx, await excel(readme, tables)),
    csv: write(files.csv, zip),
    json: write(files.json, jsonFile(readme, tables)),
    coverage,
    rows: tables.reduce((sum, { rows }) => sum + rows.length, 0),
  };
  console.log(
    `Downloads: ${page.route}: ${tables.map((t) => `${t.name} ${t.rows.length}`).join(", ")} (${((Date.now() - started) / 1000).toFixed(1)} s)`,
  );
}
fs.writeFileSync(indexFile, JSON.stringify(index, null, 2) + "\n");
