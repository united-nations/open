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

/** USD → "$66.0B", or "$640M" below one billion, as the site writes amounts. */
export function bn(amount, digits = 1) {
  if (Math.abs(amount) < 1e9) return `$${Math.round(amount / 1e6)}M`;
  return `$${(amount / 1e9).toFixed(digits)}B`;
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
  // FAQ examples use the latest year with every input below.
  const year = 2025;
  const cebYear = ceb(year);
  add(`ceb.${year}.total`, bn(cebYear.total));
  add(`ceb.${year}.secretariat`, bn(cebYear.get("UN Secretariat"), 2));
  add(
    `ceb.${year}.peacekeeping`,
    bn(cebYear.get("Peacekeeping Operations"), 2),
  );
  for (const [key, entity] of [
    ["unhcr", "UNHCR"],
    ["unrwa", "UNRWA"],
    ["unwomen", "UN Women"],
  ])
    add(`ceb.${year}.${key}`, bn(cebYear.get(entity), 2));

  // CEB expenses by geographic level. Regions include subregions.
  const levels = { country: 0, region: 0, subregion: 0, global: 0 };
  for (const row of data(`geographic-expenses-${year}.json`)) {
    if (!(row.level in levels))
      throw new Error(`FAQ figures: unknown location level ${row.level}`);
    levels[row.level] += need(row.total, `location ${row.name}`);
  }
  add(`locations.${year}.countries`, bn(levels.country));
  add(`locations.${year}.regions`, bn(levels.region + levels.subregion));
  add(`locations.${year}.global`, bn(levels.global));

  // Revenue by financing instrument, all organizations, as shares.
  const pct = (part, whole) => `${Math.round((part / whole) * 100)}%`;
  for (const revenueYear of [year]) {
    const types = {};
    for (const [entity, row] of Object.entries(
      data(`entity-revenue-${revenueYear}.json`),
    ))
      for (const [type, amount] of Object.entries(row.by_type ?? {}))
        types[type] =
          (types[type] ?? 0) + need(amount, `${revenueYear} ${entity} ${type}`);
    const total = sum(Object.values(types));
    add(`revenue.${revenueYear}.total`, bn(total));
    for (const [key, type] of [
      ["assessed", "Assessed"],
      ["core", "Voluntary un-earmarked"],
      ["earmarked", "Voluntary earmarked"],
      ["other", "Other"],
    ])
      add(
        `revenue.${revenueYear}.${key}`,
        pct(need(types[type], `${revenueYear} ${type}`), total),
      );
  }

  // CEB functions.
  const functions = data("function-expenses.json").data.find(
    (row) => row.year === year,
  );
  if (!functions) throw new Error(`FAQ figures: no ${year} functions`);
  for (const key of ["humanitarian", "development", "peace", "global"])
    add(
      `functions.${year}.${key}`,
      bn(need(functions.functions[key], `function ${key}`)),
    );

  // The four extrabudgetary measures come from the corresponding page data.
  const revenue = data(`entity-revenue-${year}.json`)["UN Secretariat"].by_type;
  add(
    `ceb.${year}.voluntary`,
    bn(
      need(revenue["Voluntary earmarked"], "earmarked revenue") +
        need(revenue["Voluntary un-earmarked"], "core revenue"),
    ),
  );
  const funds = data(`budget-trust-funds-${year}.json`).nodes.find(
    (node) => node.id === "trust-funds",
  );
  add(
    `trust-funds.${year}.expenditure`,
    bn(need(funds?.amount, "trust funds")),
  );

  const overview = data(`secretariat-overview-${year}.json`);
  add(`overview.${year}.total`, bn(need(overview.meta.total, "overview"), 2));
  const records = overview.records.filter(
    (row) => row.funding_source === "extrabudgetary",
  );
  if (!records.length)
    throw new Error("FAQ figures: no extrabudgetary records");
  add(
    `overview.${year}.extrabudgetary`,
    bn(sum(records.map((row) => need(row.amount, "overview expenditure")))),
  );

  const peacekeeping = overview.records.filter(
    (row) =>
      row.arrangement?.family === "peacekeeping" &&
      row.funding_source === "other_assessed",
  );
  if (!peacekeeping.length)
    throw new Error("FAQ figures: no assessed peacekeeping records");
  add(
    `overview.${year}.peacekeeping`,
    bn(
      sum(peacekeeping.map((row) => need(row.amount, "overview peacekeeping"))),
      2,
    ),
  );

  const ppb = data(`budget-ppb-${year}.json`);
  if (ppb.meta?.measure !== "expenditure")
    throw new Error(`FAQ figures: budget-ppb-${year} is not expenditure`);
  const budget = ppb.nodes.find((node) => node.id === "whole");
  add(
    `ppb.${year}.regular-budget`,
    bn(need(budget?.values.regular_budget, "regular-budget expenditure"), 2),
  );
  add(
    `ppb.${year}.extrabudgetary`,
    bn(need(budget?.values.extrabudgetary, "extrabudgetary expenditure")),
  );

  // Source dates. The latest year in the manifest gives the current snapshot.
  add(
    "ceb.retrieved",
    longDate(data("ceb-source.json").retrievedAt, "CEB retrieval"),
  );
  const manifest = data("manifest.json");
  // The site shows CEB assessment data only for the years that
  // src/lib/cebAssessments.ts lists; the FAQ must name the same years.
  const cebSource = fs.readFileSync(
    path.join(root, "src", "lib", "cebAssessments.ts"),
    "utf8",
  );
  const cebYears = cebSource.match(
    /CEB_ASSESSMENT_DISPLAY_YEARS:\s*readonly number\[\]\s*=\s*\[([\d,\s]+)\]/,
  );
  if (!cebYears)
    throw new Error("FAQ figures: CEB_ASSESSMENT_DISPLAY_YEARS not found");
  const cebDisplay = cebYears[1].split(",").map((year) => Number(year.trim()));
  const cebDisplayYear = (year) => cebDisplay.includes(year);
  const latest = (key, file) => {
    const year = manifest[key]?.max;
    if (!Number.isInteger(year))
      throw new Error(`FAQ figures: no manifest year for ${key}`);
    return longDate(data(`${file}-${year}.json`).meta?.as_of, `${file} as_of`);
  };
  // Year ranges, e.g. {{years.entitySpending}} → "2011–2025".
  for (const key of [
    "entitySpending",
    "donors",
    "geographicExpenses",
    "sdgExpenses",
    "cebAssessments",
    "pooledFunds",
    "ochaFunds",
    "secretariatOverview",
    "budgetPpb",
    "budgetPpbApproved",
    "budgetTrustFunds",
    "regularBudgetContributors",
    "regularBudgetOutstanding",
  ]) {
    let years = manifest[key]?.years;
    if (key === "cebAssessments") years = years?.filter(cebDisplayYear);
    if (
      !Array.isArray(years) ||
      !years.every(Number.isInteger) ||
      !years.length
    )
      throw new Error(`FAQ figures: no manifest years for ${key}`);
    const min = Math.min(...years);
    const max = Math.max(...years);
    add(`years.${key}`, min === max ? `${min}` : `${min}–${max}`);
  }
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

const TOKEN = /\{\{\s*([A-Za-z0-9.-]+)\s*\}\}/g;

/** Replace each `{{name}}` in `text`. `where` names the note for errors. */
export function fillFigures(text, figures, where) {
  const filled = text.replace(TOKEN, (_, name) => {
    if (!(name in figures))
      throw new Error(`${where}: unknown figure {{${name}}}`);
    return figures[name];
  });
  if (filled.includes("{{") || filled.includes("}}"))
    throw new Error(`${where}: a {{figure}} name is not filled: ${filled}`);
  return filled;
}
