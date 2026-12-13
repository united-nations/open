// Build the omni-search index from the static datasets.
//
//   node scripts/build-search-index.mjs          write public/data/search-index.json
//   node scripts/build-search-index.mjs --check  fail if the committed file is stale
//
// Each record names its targets as [drawer, value, years(, label)] or
// ["page", path, label]; src/lib/deepLinks.ts turns them into links. Every
// target is a drawer or page that is enabled in the `full` profile. `years`
// lists the calendar years in which the page can open the value
// (peacekeeping: the year in which the July–June cycle ends), e.g.
// "2011-2025" or "2019,2021-2025". Values never carry a year: search opens
// the reader's global year. The browser drops targets that its build
// profile disables.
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
    "joint programmes",
    "OCHA pooled funds",
    "humanitarian pooled funds",
    "country-based pooled funds",
    "CBPF",
    "CERF",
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
  let navigation, functions, deepLinks, searchLib;
  try {
    navigation = await moduleAt("src/lib/navigation.ts");
    functions = await moduleAt("src/lib/functions.ts");
    deepLinks = await moduleAt("src/lib/deepLinks.ts");
    searchLib = await moduleAt("src/lib/search/index.ts");
  } finally {
    process.chdir(cwd);
  }
  const {
    isRouteEnabled,
    SYSTEM_NAV,
    SECRETARIAT_NAV,
    SYSTEM_CONTRIBUTOR_NAV,
  } = navigation;
  const { personnelValue, staffCountryValue } = deepLinks;
  const { compactYears } = searchLib;

  const manifest = read("public/data/manifest.json");
  const yearsOf = (dataset) => {
    const years = manifest[dataset]?.years;
    if (!Array.isArray(years) || !years.length)
      throw new Error(`manifest: no years for ${dataset}`);
    return [...years].sort((a, b) => a - b);
  };
  const inputs = {};
  const readInput = (file, dataset) => {
    inputs[file] = dataset;
    return read(file);
  };
  const loadStatic = (file) => readInput(file, "static");
  /**
   * One dataset over all its years. `items(data)` yields [value, info]; the
   * result maps each value to the calendar years with it (peacekeeping:
   * `shift` 1, the year in which the cycle ends) and the info of its
   * latest year.
   */
  const across = (dataset, stem, items, { shift = 0, years } = {}) => {
    const out = new Map();
    for (const year of years ?? yearsOf(dataset)) {
      const data = readInput(`public/data/${stem}-${year}.json`, dataset);
      for (const [value, info] of items(data)) {
        const entry = out.get(value) ?? { years: new Set() };
        entry.years.add(year + shift);
        entry.info = info;
        out.set(value, entry);
      }
    }
    return out;
  };
  /** Union of several `across` results (budget stages). */
  const merged = (...maps) => {
    const out = new Map();
    for (const map of maps)
      for (const [value, { years, info }] of map) {
        const entry = out.get(value) ?? { years: new Set() };
        for (const year of years) entry.years.add(year);
        // The latest stage file wins for the label.
        if (!entry.info || Math.max(...years) >= entry.latest) {
          entry.info = info;
          entry.latest = Math.max(...years);
        }
        out.set(value, entry);
      }
    return out;
  };
  const target = (drawer, value, years, label) =>
    label
      ? [drawer, value, compactYears(years), label]
      : [drawer, value, compactYears(years)];

  const records = new Map();
  const add = (record) => {
    if (records.has(record.id)) throw new Error(`duplicate id ${record.id}`);
    records.set(record.id, record);
    return record;
  };

  // ---- Member States ---------------------------------------------------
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
      context: "Member State",
      targets: [],
    });
    for (const name of [state.name, ...state.aliases])
      stateByName.set(name, record);
  }
  for (const name of Object.keys(COMMON_NAMES))
    if (!stateByName.has(name)) throw new Error(`COMMON_NAMES: ${name}`);

  // ---- UN System organizations ----------------------------------------
  const entities = new Map(
    loadStatic("public/data/entities.json").map((e) => [e.entity, e]),
  );
  const organizations = merged(
    across("entitySpending", "entity-spending", (rows) =>
      rows.map((row) => [row.entity, null]),
    ),
    across("entityRevenue", "entity-revenue", (data) =>
      Object.keys(data).map((entity) => [entity, null]),
    ),
  );
  const staffOrgs = across("personnel", "personnel", (data) =>
    data.organizations.map((row) => [row.org, null]),
  );
  const orgRecords = new Map();
  for (const [code, { years }] of organizations) {
    const entity = entities.get(code);
    const long = entity?.entity_long;
    const record = add({
      id: `org:${code}`,
      type: "organization",
      label: long && long !== code ? long : code,
      code: long && long !== code ? code : undefined,
      context: entity?.system_grouping ?? undefined,
      targets: [target("organization", code, years)],
    });
    const staff = staffOrgs.get(code);
    if (staff)
      record.targets.push(
        target("personnel", personnelValue(code), staff.years),
      );
    orgRecords.set(code, record);
  }

  // ---- Secretariat entities ---------------------------------------------
  const ppbStages = [
    ["budgetPpb", "budget-ppb-expenditure"],
    ["budgetPpbApproved", "budget-ppb-approved"],
    ["budgetPpbProposed", "budget-ppb-proposed"],
  ];
  const ppbNodes = merged(
    ...ppbStages.map(([dataset, stem]) =>
      across(dataset, stem, (data) => {
        const byId = new Map(data.nodes.map((node) => [node.id, node]));
        return data.nodes.map((node) => [node.id, { node, byId }]);
      }),
    ),
  );
  const trustFundNodes = across(
    "budgetTrustFunds",
    "budget-trust-funds",
    (data) => data.nodes.map((node) => [node.id, { node }]),
  );
  /** The node of each entity acronym (latest year) in a budget. */
  const entityNodes = (nodes, isUnit) => {
    const out = new Map();
    for (const [id, entry] of nodes) {
      const code = isUnit(entry.info.node);
      if (!code) continue;
      const current = out.get(code);
      if (!current || Math.max(...entry.years) > Math.max(...current.years))
        out.set(code, { id, years: entry.years });
    }
    return out;
  };
  const ppbEntity = entityNodes(ppbNodes, (node) =>
    node.kind === "entity" ? node.entity?.acronym : null,
  );
  const trustFundEntity = entityNodes(trustFundNodes, (node) =>
    node.tier === "budget_unit" && node.kind === "entity" ? node.code : null,
  );
  const matchedUnits = new Set();
  const secretariat = across(
    "secretariatOverview",
    "secretariat-overview",
    (data) => data.entities.map((entity) => [entity.code, entity]),
  );
  const actorRecords = new Map(orgRecords);
  for (const [code, { years, info: entity }] of secretariat) {
    const targets = [target("secretariatEntity", code, years)];
    for (const [drawer, units] of [
      ["budget", ppbEntity],
      ["trustFund", trustFundEntity],
    ]) {
      const unit = units.get(code);
      if (!unit) continue;
      matchedUnits.add(unit.id);
      targets.push(target(drawer, unit.id, unit.years));
    }
    const org = orgRecords.get(code);
    if (org) {
      // Reports to CEB on its own and is part of the Secretariat overview.
      org.targets.push(...targets);
      continue;
    }
    actorRecords.set(
      code,
      add({
        id: `sec:${code}`,
        type: "secretariatEntity",
        label: entity.name && entity.name !== code ? entity.name : code,
        code: entity.name && entity.name !== code ? code : undefined,
        context: entity.primary_priority ?? undefined,
        targets,
      }),
    );
  }

  // ---- Contributors -------------------------------------------------------
  // UN entities that also make contributions: explicit names only.
  const contributorEntities = loadStatic(
    "src/lib/search/contributor-entities.json",
  ).contributors;
  const actorOf = (name) => {
    const code = contributorEntities[name];
    if (code === undefined) return undefined;
    const record = actorRecords.get(code);
    if (!record) throw new Error(`contributor-entities: no entity ${code}`);
    return record;
  };
  const contributors = new Map();
  const contributorRecord = (name, context) => {
    let record = contributors.get(name);
    if (!record) {
      record = add({
        id: `contributor:${name}`,
        type: "contributor",
        label: name,
        context,
        targets: [],
      });
      contributors.set(name, record);
    }
    return record;
  };
  const AGGREGATE_CONTEXT = {
    reported_aggregate: "Contributor group reported by CEB",
    calculated_balance: "Calculated balance of a contributor category",
  };
  const donors = across("donors", "donors", (data) =>
    Object.entries(data).map(([name, donor]) => [name, donor]),
  );
  for (const [name, { years, info: donor }] of donors) {
    const state = stateByName.get(name);
    if (donor.status === "member" && !state)
      throw new Error(`CEB member ${name} is not in member-states.json`);
    const kind = donor.record_kind ?? "reported_named";
    if (kind !== "reported_named") {
      const context = AGGREGATE_CONTEXT[kind];
      if (!context) throw new Error(`donors: record_kind ${kind} (${name})`);
      contributorRecord(name, context).targets.push(
        target("donor", name, years),
      );
      continue;
    }
    const actor = !state && actorOf(name);
    (state ?? actor ?? contributorRecord(name)).targets.push(
      target(
        "donor",
        name,
        years,
        actor ? "Contributions made to UN System organizations" : undefined,
      ),
    );
  }

  const assessmentYears = yearsOf("cebAssessments").filter(
    // As CEB_ASSESSMENT_DISPLAY_YEARS (src/lib/useYearRanges.tsx).
    (year) => [2024, 2025].includes(year),
  );
  for (const [id, { years, info: row }] of across(
    "cebAssessments",
    "ceb-assessments",
    (data) => data.contributors.map((row) => [row.id, row]),
    { years: assessmentYears },
  )) {
    const state =
      stateByName.get(row.name) ??
      row.aliases?.map((alias) => stateByName.get(alias)).find(Boolean);
    if (state) state.targets.push(target("assessment", id, years));
  }

  const names = (data) => data.contributors.map((row) => [row.name, row]);
  for (const [name, { years }] of across(
    "regularBudgetContributors",
    "regular-budget-contributors",
    names,
  )) {
    const state = stateByName.get(name);
    if (!state) throw new Error(`RB contributor ${name} not matched`);
    state.targets.push(target("regularBudgetContributor", name, years));
  }
  for (const [name, { years }] of across(
    "peacekeepingContributors",
    "peacekeeping-contributors",
    names,
    { shift: 1 },
  )) {
    const state = stateByName.get(name);
    if (!state) throw new Error(`PKO contributor ${name} not matched`);
    state.targets.push(target("peacekeepingContributor", name, years));
  }
  // Trust fund contributors are free-text names in the source. Names of
  // Member States and UN entities are searched in all years; other names
  // only in the latest year, so the index stays small.
  const trustFundYears = yearsOf("trustFundContributors");
  const latestTrustFundYear = trustFundYears.at(-1);
  for (const [name, { years }] of across(
    "trustFundContributors",
    "trust-fund-contributors",
    names,
  )) {
    const state = stateByName.get(name);
    const actor = !state && actorOf(name);
    if (!state && !actor && !years.has(latestTrustFundYear)) continue;
    (state ?? actor ?? contributorRecord(name)).targets.push(
      target(
        "trustFundContributor",
        name,
        years,
        actor ? "Contributions made to Secretariat trust funds" : undefined,
      ),
    );
  }

  // ---- Countries and areas ------------------------------------------------
  const stateByIso3 = new Map(crosswalk.map((s) => [s.iso3, s]));
  const countryRecord = (iso3, name, context) =>
    stateByIso3.has(iso3)
      ? records.get(`ms:${iso3}`)
      : (records.get(`country:${iso3}`) ??
        add({
          id: `country:${iso3}`,
          type: "country",
          label: name,
          code: iso3,
          context,
          targets: [],
        }));
  for (const [iso3, { years, info: country }] of across(
    "countryExpenses",
    "country-expenses",
    (rows) => rows.map((row) => [row.iso3, row]),
  ))
    countryRecord(iso3, country.name, country.region).targets.push(
      target("country", iso3, years),
    );
  for (const [iso3, { years, info: row }] of across(
    "personnel",
    "personnel",
    (data) => data.dutyStations.map((row) => [row.iso3, row]),
  )) {
    if (!iso3) continue;
    countryRecord(iso3, row.country, row.region).targets.push(
      target("staffInCountry", staffCountryValue(iso3), years),
    );
  }

  // ---- Programme budget: parts, sections, subprogrammes, units ----------
  const sectionOf = (node, byId) => {
    let current = node;
    while (current && current.tier !== "section")
      current = byId.get(current.parentId);
    return current;
  };
  for (const [id, { years, info }] of ppbNodes) {
    const { node, byId } = info;
    const budgetTarget = [target("budget", id, years)];
    if (node.kind === "part") {
      add({
        id: `ppb:${id}`,
        type: "budget",
        label: node.label,
        code: `Part ${node.code}`,
        aliases: [`Part ${node.code}`],
        context: "Part of the programme budget",
        targets: budgetTarget,
      });
    } else if (node.kind === "section") {
      add({
        id: `ppb:${id}`,
        type: "budget",
        label: node.label,
        code: `Section ${node.code}`,
        aliases: [`Section ${node.code}`],
        context: "Section of the programme budget",
        targets: budgetTarget,
      });
    } else if (node.kind === "subprogramme") {
      const section = sectionOf(node, byId);
      const unit = byId.get(byId.get(node.parentId)?.parentId);
      add({
        id: `ppb:${id}`,
        type: "budget",
        label: node.label,
        code: node.code ? `Subprogramme ${node.code}` : undefined,
        context: uniq([
          section && `Section ${section.code}`,
          unit?.kind === "entity" ? (unit.entity?.acronym ?? unit.label) : null,
          section?.label,
        ]).join(" · "),
        targets: budgetTarget,
      });
    } else if (node.tier === "budget_unit" && !matchedUnits.has(id)) {
      // A budget unit of the Entities view that is not a Secretariat entity.
      const section = sectionOf(node, byId);
      add({
        id: `ppb:${id}`,
        type: "budget",
        label: node.entity?.name ?? node.label,
        code: node.entity?.acronym ?? undefined,
        context: uniq([
          "Programme budget unit",
          section && `Section ${section.code}`,
        ]).join(" · "),
        targets: budgetTarget,
      });
    }
  }

  // ---- Trust funds ------------------------------------------------------
  for (const [id, { years, info }] of trustFundNodes) {
    const { node } = info;
    if (node.tier === "detail") {
      const entity = id.match(/^trust-fund-entity:([^:]+):fund:/)?.[1];
      add({
        id: `tf:${id}`,
        type: "trustFund",
        label: node.label,
        code: node.code ?? undefined,
        context: entity ? `Trust fund · ${entity}` : "Trust fund",
        targets: [target("trustFund", id, years)],
      });
    } else if (
      node.tier === "budget_unit" &&
      node.kind === "entity" &&
      !matchedUnits.has(id)
    ) {
      add({
        id: `tf:${id}`,
        type: "trustFund",
        label: node.label,
        code: node.code && node.code !== node.label ? node.code : undefined,
        context: "Trust funds of an entity",
        targets: [target("trustFund", id, years)],
      });
    }
  }

  // ---- Peacekeeping missions -------------------------------------------
  const missions = merged(
    ...[
      ["budgetPko", "budget-pko-expenditure"],
      ["budgetPkoApproved", "budget-pko-approved"],
      ["budgetPkoProposed", "budget-pko-proposed"],
    ].map(([dataset, stem]) =>
      across(
        dataset,
        stem,
        (data) =>
          data.nodes
            .filter((node) => node.kind === "mission")
            .map((node) => [node.id, node]),
        // Years are the calendar years in which the July–June cycle ends.
        { shift: 1 },
      ),
    ),
  );
  for (const [id, { years, info: node }] of missions)
    add({
      id: `pko:${id}`,
      type: "peacekeepingMission",
      label: node.label,
      code: node.code ?? id,
      context: "Peacekeeping budget",
      targets: [target("peacekeepingMission", id, years)],
    });

  // ---- Pooled funds -------------------------------------------------------
  const mptfYears = across("pooledFunds", "pooled-funds", (data) =>
    Object.keys(data.funds).map((id) => [id, null]),
  );
  for (const fund of Object.values(
    loadStatic("public/data/pooled-funds.json").funds,
  )) {
    const entry = mptfYears.get(fund.id);
    if (!entry) continue;
    add({
      id: `fund:${fund.id}`,
      type: "pooledFund",
      label: fund.name,
      code: fund.id,
      context: uniq([
        "Pooled fund",
        "Multi-Partner Trust Fund Office",
        fund.category,
      ]).join(" · "),
      targets: [target("pooledFund", fund.id, entry.years)],
    });
  }
  const ochaYears = across("ochaFunds", "ocha-funds", (data) =>
    Object.keys(data.funds).map((id) => [id, null]),
  );
  const OCHA_FUND_TYPES = {
    CBPF: "Country-based pooled fund",
    CERF: "Central Emergency Response Fund",
  };
  for (const fund of Object.values(
    loadStatic("public/data/ocha-funds.json").funds,
  )) {
    const entry = ochaYears.get(fund.id);
    if (!entry) continue;
    const kind = OCHA_FUND_TYPES[fund.type];
    if (!kind) throw new Error(`ocha-funds: type ${fund.type}`);
    add({
      id: `ocha:${fund.id}`,
      type: "pooledFund",
      label: fund.type === "CBPF" ? `${fund.name} pooled fund` : fund.name,
      code: fund.type,
      aliases: fund.type === "CBPF" ? [fund.name] : undefined,
      context: `Pooled fund · Managed by OCHA · ${kind}`,
      targets: [target("ochaFund", fund.id, entry.years)],
    });
  }

  // ---- Goals and functions ------------------------------------------------
  const sdgYears = new Set(yearsOf("sdgExpenses"));
  for (const year of sdgYears)
    readInput(`public/data/sdg-expenses-${year}.json`, "sdgExpenses");
  for (const goal of loadStatic("public/data/sdgs.json")) {
    add({
      id: `sdg:${goal.number}`,
      type: "goal",
      label: `Goal ${goal.number}: ${goal.shortTitle}`,
      aliases: [`SDG ${goal.number}`, `SDG${goal.number}`, goal.shortTitle],
      targets: [target("goal", String(goal.number), sdgYears)],
    });
  }
  const functionYears = new Map();
  for (const row of loadStatic("public/data/function-expenses.json").data)
    for (const key of Object.keys(row.functions)) {
      const years = functionYears.get(key) ?? new Set();
      years.add(row.year);
      functionYears.set(key, years);
    }
  for (const item of functions.UN_FUNCTIONS) {
    const years = functionYears.get(item.key);
    if (!years) continue;
    add({
      id: `function:${item.key}`,
      type: "function",
      label: item.label,
      context: "UN System function",
      targets: [target("function", item.key, years)],
    });
  }

  // ---- Chart groups -------------------------------------------------------
  // Secretariat priority areas and UN System groupings: each opens its page
  // zoomed into that group of the treemap (`?group=`, src/lib/zoomParam.ts).
  const groupRecords = [
    [
      new Set(
        [...secretariat.values()]
          .map(({ info }) => info.primary_priority)
          .filter(Boolean),
      ),
      "priority",
      "/secretariat",
      "Secretariat overview",
      "UN Secretariat priority area",
      ["priority area", "priority areas"],
    ],
    [
      new Set(
        [...entities.values()]
          .filter((entity) => orgRecords.has(entity.entity))
          .map((entity) => entity.system_grouping)
          .filter(Boolean),
      ),
      "grouping",
      "/system/organizations",
      "Organizations",
      "UN System Chart grouping",
      ["UN System grouping", "UN System Chart"],
    ],
  ];
  for (const [
    names,
    prefix,
    path,
    pageLabel,
    context,
    aliases,
  ] of groupRecords) {
    for (const name of [...names].sort()) {
      add({
        id: `${prefix}:${name}`,
        type: "group",
        label: name,
        aliases,
        context,
        targets: [
          ["page", `${path}?group=${encodeURIComponent(name)}`, pageLabel],
        ],
      });
    }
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
  // Budget lines whose id changed between years: one record, one target
  // per id. The browser opens the id of the reader's year.
  const byName = new Map();
  for (const record of records.values()) {
    if (record.type !== "budget" && record.type !== "trustFund") continue;
    const key = `${record.type}\u0000${record.label}\u0000${record.context}`;
    const first = byName.get(key);
    if (!first) {
      byName.set(key, record);
      continue;
    }
    first.targets.push(...record.targets);
    records.delete(record.id);
  }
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
