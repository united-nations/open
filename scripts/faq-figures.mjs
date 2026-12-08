// Figures that FAQ text quotes, read from the site's data files at build time.
//
// A note writes `{{name}}` and scripts/build-notes.mjs puts the formatted
// value in its place. So the FAQ text changes when the data changes, and an
// unknown name stops the build.
//
// Years: 2025 is the default. Figures that include the International Trade
// Centre (ITC) use 2024, because ITC did not report to CEB for 2025, so
// system-wide totals for 2025 are not complete. The Secretariat bridge is for
// 2024 only.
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

/** USD → "$448m". */
export function m(amount) {
  return `$${Math.round(amount / 1e6).toLocaleString("en-US")}m`;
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
      rows,
      total: sum(rows.map((row) => need(row.amount, `${year} ${row.entity}`))),
      get: (entity) => need(byEntity.get(entity), `CEB ${year} ${entity}`),
    };
  };
  const ceb2024 = ceb(2024);
  const ceb2025 = ceb(2025);
  add("ceb.2024.total", bn(ceb2024.total));
  add("ceb.2025.total", bn(ceb2025.total));
  add("ceb.2024.lines", String(ceb2024.rows.length));
  for (const [key, entity] of [
    ["unhcr", "UNHCR"],
    ["unrwa", "UNRWA"],
    ["unwomen", "UN Women"],
  ])
    add(`ceb.2025.${key}`, bn(ceb2025.get(entity), 2));
  add("ceb.2024.secretariat", bn(ceb2024.get("UN Secretariat"), 2));
  add("ceb.2024.peacekeeping", bn(ceb2024.get("Peacekeeping Operations"), 2));
  add(
    "ceb.2024.secretariat-both",
    bn(
      ceb2024.get("UN Secretariat") + ceb2024.get("Peacekeeping Operations"),
      2,
    ),
  );
  add("ceb.2025.peacekeeping", bn(ceb2025.get("Peacekeeping Operations"), 2));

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

  // CEB locations (2024: the totals include ITC).
  const byLevel = {};
  for (const row of data("geographic-expenses-2024.json"))
    byLevel[row.level] =
      (byLevel[row.level] ?? 0) + sum(Object.values(row.entities));
  add("locations.2024.countries", bn(need(byLevel.country, "country level")));
  add(
    "locations.2024.regions",
    bn(
      need(byLevel.region, "region level") +
        need(byLevel.subregion, "subregion level"),
    ),
  );
  add("locations.2024.global", bn(need(byLevel.global, "global level")));

  // CEB goals (2024: the totals include ITC).
  const sdg = data("sdg-expenses-2024.json");
  const goals = sum(
    Array.from({ length: 17 }, (_, index) =>
      need(sdg[String(index + 1)]?.total, `SDG ${index + 1}`),
    ),
  );
  const notSpecified = need(sdg.sdg_not_specified?.total, "SDG not specified");
  add("goals.2024.total", bn(goals + sdg.non_sdg.total + notSpecified));
  add("goals.2024.goals", bn(goals));
  add("goals.2024.non-sdg", bn(need(sdg.non_sdg?.total, "Non-SDG")));
  add(
    "goals.2024.not-specified",
    Math.abs(notSpecified) < 0.1e9 ? "less than $0.1bn" : bn(notSpecified),
  );

  // Secretariat overview.
  const overview = (year) => data(`secretariat-overview-${year}.json`);
  const overview2024 = overview(2024);
  add("overview.2024.total", bn(need(overview2024.meta.total, "overview"), 2));
  const overview2025 = overview(2025);
  const overviewEntity = (file, code) => {
    const entity = file.entities.find((item) => item.code === code);
    if (!entity) throw new Error(`FAQ figures: no overview entity ${code}`);
    return entity;
  };
  for (const [key, code] of [
    ["unrwa", "UNRWA"],
    ["unhcr", "UNHCR"],
    ["unwomen", "UN Women"],
  ])
    add(
      `overview.2025.${key}`,
      m(need(overviewEntity(overview2025, code).total, `overview ${code}`)),
    );
  const extrabudgetary = (code) =>
    need(
      sum(
        overviewEntity(overview2024, code)
          .cells.filter((cell) => cell.funding_source === "extrabudgetary")
          .map((cell) => cell.amount),
      ),
      `overview extrabudgetary ${code}`,
    );
  const separate = ["UNEP", "UNODC", "UN-Habitat", "ITC"];
  for (const code of separate)
    add(`overview.2024.xb.${code.toLowerCase()}`, m(extrabudgetary(code)));
  add("overview.2024.xb.separate", bn(sum(separate.map(extrabudgetary)), 2));

  // Programme budget (budget document).
  const ppb = (year) => {
    const nodes = data(`budget-ppb-${year}.json`).nodes;
    return (id) => {
      const node = nodes.find((item) => item.id === id);
      if (!node) throw new Error(`FAQ figures: no PPB ${year} node ${id}`);
      return node;
    };
  };
  const ppb2024 = ppb(2024);
  add(
    "ppb.2024.regular-budget",
    bn(need(ppb2024("whole").values.regular_budget, "PPB regular budget"), 2),
  );
  add(
    "ppb.2024.extrabudgetary",
    bn(need(ppb2024("whole").values.extrabudgetary, "PPB extrabudgetary")),
  );
  add(
    "ppb.2024.xb.grant-entities",
    bn(
      sum(
        ["section-25", "section-26", "section-17"].map((id) =>
          need(ppb2024(id).values.extrabudgetary, `PPB ${id}`),
        ),
      ),
      2,
    ),
  );
  const ppb2025 = ppb(2025);
  add(
    "ppb.2025.unrwa",
    bn(need(ppb2025("section-26").amount, "PPB section 26"), 2),
  );

  // Peacekeeping budget. budget-pko-* files use the start year of the
  // July–June year: 2024 is 2024/25, which CEB labels 2025.
  add(
    "pko.2024-25.expenditure",
    bn(need(data("budget-pko-expenditure-2024.json").meta.total, "PKO"), 2),
  );

  // The 2024 bridge from the CEB accounts to the Secretariat overview.
  const bridge = readJson(root, "data/secretariat-ceb-bridge-2024.json");
  const row = (label) => {
    const item = bridge.extrabudgetary.rows.find((r) => r.label === label);
    if (!item) throw new Error(`FAQ figures: no bridge row ${label}`);
    return need(item.amount, `bridge ${label}`) * 1e6;
  };
  add("bridge.2024.xb.accounts", bn(row("Accounts (CEB)")));
  add("bridge.2024.xb.trust-funds", bn(row("Trust fund accounts")));
  add("bridge.2024.xb.expenditure", bn(row("Expenditure")));
  const step = (id) => {
    const item = bridge.steps.find((s) => s.id === id);
    if (!item) throw new Error(`FAQ figures: no bridge step ${id}`);
    return need(item.amount, `bridge step ${id}`) * 1e6;
  };
  add("bridge.2024.mptf", m(step("mptf")));
  add(
    "bridge.2024.gap",
    bn(Math.abs(bridge.end.amount - bridge.start.amount) * 1e6, 2),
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
