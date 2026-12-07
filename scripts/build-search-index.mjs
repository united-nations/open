// Build the omni-search index from the static datasets.
//
//   node scripts/build-search-index.mjs          write public/data/search-index.json
//   node scripts/build-search-index.mjs --check  fail if the committed file is stale
//
// Each record names its targets as [drawer, value(, year)] or
// ["page", path, label]; src/lib/deepLinks.ts turns them into links. Every
// target is a drawer or page that is enabled in the `full` profile and whose
// value the page can open in the given year (?year=; peacekeeping: the
// calendar year in which the cycle ends). Values never carry a year.
// The browser drops targets that its build profile disables.
//
// Joins are exact: Member States by name, the aliases in
// src/lib/search/member-states.json and ISO3. Nothing is matched by a guess.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUTPUT = "public/data/search-index.json";

process.env.NEXT_PUBLIC_SITE_VARIANT = "full";

function read(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
}

/** Short names that people type; search aliases only, never a data join. */
const COMMON_NAMES = {
  "Bolivia (Plurinational State of)": ["Bolivia"],
  "Côte d'Ivoire": ["Ivory Coast"],
  "Democratic People's Republic of Korea": ["North Korea", "DPRK"],
  "Democratic Republic of the Congo": ["DR Congo", "DRC"],
  "Iran (Islamic Republic of)": ["Iran"],
  "Lao People's Democratic Republic": ["Laos"],
  "Micronesia (Federated States of)": ["Micronesia"],
  "Republic of Korea": ["South Korea"],
  "Republic of Moldova": ["Moldova"],
  "Russian Federation": ["Russia"],
  "Syrian Arab Republic": ["Syria"],
  Türkiye: ["Turkey"],
  "United Kingdom of Great Britain and Northern Ireland": ["UK"],
  "United Republic of Tanzania": ["Tanzania"],
  "United States of America": ["United States", "USA", "US"],
  "Venezuela (Bolivarian Republic of)": ["Venezuela"],
};

/** Pages that the nav lists only as aliases of a tab. */
const SUBPAGE_LABELS = {
  "/system/contributors/assessments": "Assessed contributions",
  "/secretariat/programme-budget/contributors": "Programme budget contributors",
  "/secretariat/peacekeeping-budget/contributors":
    "Peacekeeping budget contributors",
  "/secretariat/peacekeeping-budget/peace-operations": "Peace operations",
  "/secretariat/trust-funds/contributors": "Trust fund contributors",
};

/** What people call a page; search aliases only. */
const PAGE_ALIASES = {
  "/system/contributors/assessments": [
    "assessments",
    "assessed contributions",
    "outstanding assessments",
    "arrears",
  ],
  "/system/pooled-funds": [
    "pooled funds",
    "MPTF",
    "Multi-Partner Trust Fund Office",
    "OCHA pooled funds",
    "country-based pooled funds",
    "CBPF",
  ],
  "/secretariat/programme-budget": ["regular budget", "PPB"],
  "/secretariat/programme-budget/contributors": [
    "regular budget assessments",
    "assessments",
    "honour roll",
    "honor roll",
    "outstanding contributions",
    "arrears",
    "scale of assessments",
  ],
  "/secretariat/peacekeeping-budget/contributors": [
    "peacekeeping assessments",
    "assessments",
    "arrears",
  ],
  "/secretariat/trust-funds": ["extrabudgetary", "XB"],
};

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

export async function buildSearchIndex() {
  const { moduleAt } = await import("../src/lib/tests/moduleAt.mjs");
  const cwd = process.cwd();
  process.chdir(ROOT);
  let navigation, functions, deepLinks;
  try {
    navigation = await moduleAt("src/lib/navigation.ts");
    functions = await moduleAt("src/lib/functions.ts");
    deepLinks = await moduleAt("src/lib/deepLinks.ts");
  } finally {
    process.chdir(cwd);
  }
  const {
    isRouteEnabled,
    SYSTEM_NAV,
    SECRETARIAT_NAV,
    SYSTEM_CONTRIBUTOR_NAV,
  } = navigation;
  const { personnelValue } = deepLinks;

  const manifest = read("public/data/manifest.json");
  const year = (dataset) => {
    const value = manifest[dataset]?.default;
    if (!Number.isInteger(value)) throw new Error(`manifest: no ${dataset}`);
    return value;
  };
  const inputs = {};
  const load = (dataset, stem) => {
    const file = `public/data/${stem}-${year(dataset)}.json`;
    inputs[file] = dataset;
    return read(file);
  };
  const loadStatic = (file) => {
    inputs[file] = "static";
    return read(file);
  };

  const records = new Map();
  const add = (record) => {
    if (records.has(record.id)) throw new Error(`duplicate id ${record.id}`);
    records.set(record.id, record);
    return record;
  };

  // ---- Member States and contributors -------------------------------
  const crosswalk = loadStatic(
    "src/lib/search/member-states.json",
  ).memberStates;
  const stateByName = new Map();
  for (const state of crosswalk) {
    const record = add({
      id: `ms:${state.iso3}`,
      type: "memberState",
      label: state.name,
      code: state.iso3,
      aliases: uniq([
        state.iso2,
        ...state.aliases,
        ...(COMMON_NAMES[state.name] ?? []),
      ]),
      targets: [],
    });
    for (const name of [state.name, ...state.aliases])
      stateByName.set(name, record);
  }
  for (const name of Object.keys(COMMON_NAMES))
    if (!stateByName.has(name)) throw new Error(`COMMON_NAMES: ${name}`);

  const donorsYear = year("donors");
  const donors = load("donors", "donors");
  const contributors = new Map();
  const contributorRecord = (name) => {
    let record = contributors.get(name);
    if (!record) {
      record = add({
        id: `contributor:${name}`,
        type: "contributor",
        label: name,
        targets: [],
      });
      contributors.set(name, record);
    }
    return record;
  };
  for (const [name, donor] of Object.entries(donors)) {
    const state = stateByName.get(name);
    if (donor.status === "member" && !state)
      throw new Error(`CEB member ${name} is not in member-states.json`);
    if (donor.record_kind && donor.record_kind !== "reported_named") continue;
    (state ?? contributorRecord(name)).targets.push([
      "donor",
      name,
      donorsYear,
    ]);
  }

  for (const row of load(
    "regularBudgetContributors",
    "regular-budget-contributors",
  ).contributors) {
    const state = stateByName.get(row.name);
    if (!state) throw new Error(`RB contributor ${row.name} not matched`);
    state.targets.push(["regularBudgetContributor", row.name]);
  }
  for (const row of load(
    "peacekeepingContributors",
    "peacekeeping-contributors",
  ).contributors) {
    const state = stateByName.get(row.name);
    if (!state) throw new Error(`PKO contributor ${row.name} not matched`);
    state.targets.push(["peacekeepingContributor", row.name]);
  }
  for (const row of load("trustFundContributors", "trust-fund-contributors")
    .contributors) {
    (stateByName.get(row.name) ?? contributorRecord(row.name)).targets.push([
      "trustFundContributor",
      row.name,
    ]);
  }

  const countriesYear = year("countryExpenses");
  const stateByIso3 = new Map(crosswalk.map((s) => [s.iso3, s]));
  for (const country of load("countryExpenses", "country-expenses")) {
    const state = stateByIso3.get(country.iso3);
    const record = state
      ? records.get(`ms:${state.iso3}`)
      : add({
          id: `country:${country.iso3}`,
          type: "country",
          label: country.name,
          code: country.iso3,
          context: country.region,
          targets: [],
        });
    record.targets.push(["country", country.iso3, countriesYear]);
  }
  for (const state of crosswalk) {
    const record = records.get(`ms:${state.iso3}`);
    record.context = `Member State · ${record.targets.length} data views`;
  }

  // ---- UN System organizations ----------------------------------------
  const entities = new Map(
    loadStatic("public/data/entities.json").map((e) => [e.entity, e]),
  );
  const spendingYear = year("entitySpending");
  const spending = load("entitySpending", "entity-spending");
  const personnelYear = year("personnel");
  const staffOrgs = new Set(
    load("personnel", "personnel").organizations.map((o) => o.org),
  );
  const orgRecords = new Map();
  for (const row of spending) {
    const entity = entities.get(row.entity);
    const long = entity?.entity_long;
    const record = add({
      id: `org:${row.entity}`,
      type: "organization",
      label: long && long !== row.entity ? long : row.entity,
      code: long && long !== row.entity ? row.entity : undefined,
      context: entity?.system_grouping ?? undefined,
      targets: [["organization", row.entity, spendingYear]],
    });
    if (staffOrgs.has(row.entity))
      record.targets.push([
        "personnel",
        personnelValue(row.entity),
        personnelYear,
      ]);
    orgRecords.set(row.entity, record);
  }

  // ---- Secretariat entities ---------------------------------------------
  const ppb = load("budgetPpb", "budget-ppb-expenditure");
  const trustFunds = load("budgetTrustFunds", "budget-trust-funds");
  const ppbEntityNode = new Map();
  for (const node of ppb.nodes)
    if (node.kind === "entity" && node.entity?.acronym)
      ppbEntityNode.set(node.entity.acronym, node.id);
  const trustFundEntityNode = new Map();
  for (const node of trustFunds.nodes)
    if (node.tier === "budget_unit" && node.kind === "entity" && node.code)
      trustFundEntityNode.set(node.code, node.id);
  for (const entity of load("secretariatOverview", "secretariat-overview")
    .entities) {
    const targets = [["secretariatEntity", entity.code]];
    if (ppbEntityNode.has(entity.code))
      targets.push(["budget", ppbEntityNode.get(entity.code)]);
    if (trustFundEntityNode.has(entity.code))
      targets.push(["trustFund", trustFundEntityNode.get(entity.code)]);
    const org = orgRecords.get(entity.code);
    if (org) {
      // Reports to CEB on its own and is part of the Secretariat overview.
      org.targets.push(...targets);
      continue;
    }
    add({
      id: `sec:${entity.code}`,
      type: "secretariatEntity",
      label:
        entity.name && entity.name !== entity.code ? entity.name : entity.code,
      code:
        entity.name && entity.name !== entity.code ? entity.code : undefined,
      context: entity.primary_priority ?? undefined,
      targets,
    });
  }

  // ---- Programme budget: parts, sections, subprogrammes ---------------
  const ppbById = new Map(ppb.nodes.map((node) => [node.id, node]));
  const sectionOf = (node) => {
    let current = node;
    while (current && current.tier !== "section")
      current = ppbById.get(current.parentId);
    return current;
  };
  for (const node of ppb.nodes) {
    if (node.kind === "part") {
      add({
        id: `ppb:${node.id}`,
        type: "budget",
        label: node.label,
        code: `Part ${node.code}`,
        aliases: [`Part ${node.code}`],
        context: "Part of the programme budget",
        targets: [["budget", node.id]],
      });
    } else if (node.kind === "section") {
      add({
        id: `ppb:${node.id}`,
        type: "budget",
        label: node.label,
        code: `Section ${node.code}`,
        aliases: [`Section ${node.code}`],
        context: "Section of the programme budget",
        targets: [["budget", node.id]],
      });
    } else if (node.kind === "subprogramme") {
      const section = sectionOf(node);
      const unit = ppbById.get(ppbById.get(node.parentId)?.parentId);
      add({
        id: `ppb:${node.id}`,
        type: "budget",
        label: node.label,
        code: node.code ? `Subprogramme ${node.code}` : undefined,
        context: uniq([
          section && `Section ${section.code}`,
          unit?.kind === "entity" ? (unit.entity?.acronym ?? unit.label) : null,
          section?.label,
        ]).join(" · "),
        targets: [["budget", node.id]],
      });
    }
  }

  // ---- Trust funds ------------------------------------------------------
  for (const node of trustFunds.nodes) {
    if (node.tier !== "detail") continue;
    const entity = node.id.match(/^trust-fund-entity:([^:]+):fund:/)?.[1];
    add({
      id: `tf:${node.id}`,
      type: "trustFund",
      label: node.label,
      code: node.code ?? undefined,
      context: entity ? `Trust fund · ${entity}` : "Trust fund",
      targets: [["trustFund", node.id]],
    });
  }

  // ---- Peacekeeping missions -------------------------------------------
  const pkoYear = year("budgetPko");
  for (const node of load("budgetPko", "budget-pko-expenditure").nodes) {
    if (node.kind !== "mission") continue;
    add({
      id: `pko:${node.id}`,
      type: "peacekeepingMission",
      label: node.label,
      code: node.code ?? node.id,
      context: "Peacekeeping budget",
      targets: [
        // ?year is the calendar year in which the July–June cycle ends.
        ["peacekeepingMission", node.id, pkoYear + 1],
      ],
    });
  }

  // ---- Pooled funds -------------------------------------------------------
  const pooledYear = year("pooledFunds");
  for (const fund of Object.values(
    loadStatic("public/data/pooled-funds.json").funds,
  )) {
    add({
      id: `fund:${fund.id}`,
      type: "pooledFund",
      label: fund.name,
      code: fund.id,
      context: uniq(["Pooled fund", fund.category]).join(" · "),
      // The fund text names the OCHA CBPF Data Hub.
      aliases: /\bCBPF\b/.test(fund.description ?? "")
        ? ["OCHA pooled funds", "country-based pooled funds", "CBPF"]
        : undefined,
      targets: [["pooledFund", fund.id, pooledYear]],
    });
  }

  // ---- Goals and functions ------------------------------------------------
  const sdgYear = year("sdgExpenses");
  for (const goal of loadStatic("public/data/sdgs.json")) {
    add({
      id: `sdg:${goal.number}`,
      type: "goal",
      label: `Goal ${goal.number}: ${goal.shortTitle}`,
      aliases: [`SDG ${goal.number}`, `SDG${goal.number}`, goal.shortTitle],
      targets: [["goal", String(goal.number), sdgYear]],
    });
  }
  const latestFunctions = loadStatic("public/data/function-expenses.json")
    .data.toSorted((a, b) => a.year - b.year)
    .at(-1);
  for (const item of functions.UN_FUNCTIONS) {
    if (!(item.key in latestFunctions.functions)) continue;
    add({
      id: `function:${item.key}`,
      type: "function",
      label: item.label,
      context: "UN System function",
      targets: [["function", item.key, latestFunctions.year]],
    });
  }

  // ---- Pages and questions ------------------------------------------------
  const pages = [
    ...SYSTEM_NAV.map((item) => [item.href, item.label, "UN System"]),
    ...SYSTEM_CONTRIBUTOR_NAV.filter(
      (item) => item.href.split("/").length > 3,
    ).map((item) => [item.href, item.label, "UN System · Contributors"]),
    ...SECRETARIAT_NAV.map((item) => [item.href, item.label, "UN Secretariat"]),
    ...Object.entries(SUBPAGE_LABELS).map(([href, label]) => [
      href,
      label,
      href.startsWith("/system") ? "UN System" : "UN Secretariat",
    ]),
    ["/about", "About the data", "Sources and method"],
    ["/about/faq", "Questions and answers", "Sources and method"],
  ];
  for (const [href, label, context] of pages) {
    if (records.has(`page:${href}`)) continue;
    add({
      id: `page:${href}`,
      type: "page",
      label,
      aliases: PAGE_ALIASES[href],
      context,
      targets: [["page", href, label]],
    });
  }
  const notes = loadStatic("src/lib/notes/generated/notes.json");
  for (const note of Object.values(notes)) {
    if (note.kind !== "faq") continue;
    add({
      id: `faq:${note.id}`,
      type: "question",
      label: note.question,
      aliases: note.aliases?.length ? note.aliases : undefined,
      context: "Question",
      targets: [["page", `/about/faq#faq-${note.id}`, "Answer"]],
    });
  }

  // ---- Finish: only enabled targets; drop records without one ----------
  const enabled = (target) =>
    isRouteEnabled(
      target[0] === "page"
        ? target[1].split("#")[0]
        : deepLinks.DRAWERS[target[0]].route,
    );
  for (const href of Object.keys(PAGE_ALIASES))
    if (!records.has(`page:${href}`)) throw new Error(`PAGE_ALIASES: ${href}`);
  const out = [];
  for (const record of records.values()) {
    record.targets = record.targets.filter(enabled);
    if (!record.targets.length) continue;
    if (record.aliases && !record.aliases.length) delete record.aliases;
    for (const key of ["code", "context"])
      if (record[key] === undefined || record[key] === "") delete record[key];
    out.push(record);
  }
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    inputs: Object.fromEntries(
      Object.entries(inputs).sort(([a], [b]) => (a < b ? -1 : 1)),
    ),
    records: out,
  };
}

export function serialize(index) {
  return JSON.stringify(index) + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = serialize(await buildSearchIndex());
  const file = path.join(ROOT, OUTPUT);
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) {
      console.error(
        `${OUTPUT} is stale. Run node scripts/build-search-index.mjs`,
      );
      process.exit(1);
    }
    console.log(`${OUTPUT} is fresh.`);
  } else {
    fs.writeFileSync(file, text);
    console.log(`Wrote ${OUTPUT}`);
  }
}
