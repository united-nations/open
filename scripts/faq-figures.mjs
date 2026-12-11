// Figures that FAQ text quotes, read from the site's data files at build time.
//
// A note writes `{{name}}` and scripts/build-notes.mjs puts the formatted
// value in its place. So the FAQ text changes when the data changes, and an
// unknown name stops the build.
//
import fs from "node:fs";
import path from "node:path";

function readJson(root, file) {
  return JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
}

/** Throw when a value is missing, so a wrong key fails loudly. */
function need(value, what) {
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new Error(`FAQ figures: no number for ${what}`);
  return value;
}

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** USD → "$66.0bn" (digits after the point: 1 by default). */
export function bn(amount, digits = 1) {
  return `$${(amount / 1e9).toFixed(digits)}bn`;
}

/** "2026-12-09" → "9 December 2026". */
function longDate(iso, what) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso))
    throw new Error(`FAQ figures: no date for ${what}`);
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Build every named figure. Values are strings, ready for the text. */
export function loadFaqFigures(root) {
  const data = (file) => readJson(root, `public/data/${file}`);
  const figures = {};
  const add = (name, value) => {
    if (name in figures) throw new Error(`FAQ figures: ${name} twice`);
    figures[name] = value;
  };

  // CEB expenses by organization.
  const ceb = (year) => {
    const rows = data(`entity-spending-${year}.json`);
    const byEntity = new Map(rows.map((row) => [row.entity, row.amount]));
    return {
      total: sum(rows.map((row) => need(row.amount, `${year} ${row.entity}`))),
      get: (entity) => need(byEntity.get(entity), `CEB ${year} ${entity}`),
    };
  };
  const ceb2024 = ceb(2024);
  const ceb2025 = ceb(2025);
  add("ceb.2024.total", bn(ceb2024.total));
  add("ceb.2025.total", bn(ceb2025.total));
  add("ceb.2024.secretariat", bn(ceb2024.get("UN Secretariat"), 2));
  add("ceb.2024.peacekeeping", bn(ceb2024.get("Peacekeeping Operations"), 2));
  // CEB functions (2024: the totals include ITC).
  const functions2024 = data("function-expenses.json").data.find(
    (row) => row.year === 2024,
  );
  if (!functions2024) throw new Error("FAQ figures: no 2024 functions");
  for (const key of ["humanitarian", "development", "peace", "global"])
    add(
      `functions.2024.${key}`,
      bn(need(functions2024.functions[key], `function ${key}`)),
    );

  // The four extrabudgetary measures come from the corresponding page data.
  const revenue = data("entity-revenue-2024.json")["UN Secretariat"].by_type;
  add(
    "ceb.2024.voluntary",
    bn(
      need(revenue["Voluntary earmarked"], "earmarked revenue") +
        need(revenue["Voluntary un-earmarked"], "core revenue"),
    ),
  );
  const funds = data("budget-trust-funds-2024.json").nodes.find(
    (node) => node.id === "trust-funds",
  );
  add("trust-funds.2024.expenditure", bn(need(funds?.amount, "trust funds")));

  const overview = data("secretariat-overview-2024.json");
  add("overview.2024.total", bn(need(overview.meta.total, "overview"), 2));
  const records = overview.records.filter(
    (row) => row.funding_source === "extrabudgetary",
  );
  if (!records.length)
    throw new Error("FAQ figures: no extrabudgetary records");
  add(
    "overview.2024.extrabudgetary",
    bn(sum(records.map((row) => need(row.amount, "overview expenditure")))),
  );

  const budget = data("budget-ppb-2024.json").nodes.find(
    (node) => node.id === "whole",
  );
  add(
    "ppb.2024.regular-budget",
    bn(need(budget?.values.regular_budget, "regular-budget expenditure"), 2),
  );
  add(
    "ppb.2024.extrabudgetary",
    bn(need(budget?.values.extrabudgetary, "extrabudgetary expenditure")),
  );

  // Source dates. The latest year in the manifest gives the current snapshot.
  add(
    "ceb.retrieved",
    longDate(data("ceb-source.json").retrievedAt, "CEB retrieval"),
  );
  const manifest = data("manifest.json");
  const latest = (key, file) => {
    const year = manifest[key]?.max;
    if (!Number.isInteger(year))
      throw new Error(`FAQ figures: no manifest year for ${key}`);
    return longDate(data(`${file}-${year}.json`).meta?.as_of, `${file} as_of`);
  };
  add(
    "honour-roll.as-of",
    latest("regularBudgetContributors", "regular-budget-contributors"),
  );
  add(
    "rb-outstanding.as-of",
    latest("regularBudgetOutstanding", "regular-budget-outstanding"),
  );

  return figures;
}

const TOKEN = /\{\{\s*([a-z0-9.-]+)\s*\}\}/g;

/** Replace each `{{name}}` in `text`. `where` names the note for errors. */
export function fillFigures(text, figures, where) {
  return text.replace(TOKEN, (_, name) => {
    if (!(name in figures))
      throw new Error(`${where}: unknown figure {{${name}}}`);
    return figures[name];
  });
}
