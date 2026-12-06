import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";

// The index lists targets that are enabled in the `full` profile.
process.env.NEXT_PUBLIC_SITE_VARIANT = "full";
const { moduleAt } = await import("./moduleAt.mjs");
const { buildSearchIndex, serialize, OUTPUT } =
  await import("../../../scripts/build-search-index.mjs");
const { isRouteEnabled } = await moduleAt("src/lib/navigation.ts");
const { UN_FUNCTIONS } = await moduleAt("src/lib/functions.ts");
const { DRAWERS, DRAWER_KINDS, deepLinkHref } = await moduleAt(
  "src/lib/deepLinks.ts",
);
const { fold, prepare, search, toLinkTarget, SEARCH_TYPES } = await moduleAt(
  "src/lib/search/index.ts",
);

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const committedText = fs.readFileSync(OUTPUT, "utf8");
const index = JSON.parse(committedText);
const manifest = read("public/data/manifest.json");
const defaultFile = (dataset, stem) =>
  read(`public/data/${stem}-${manifest[dataset].default}.json`);

test("the committed index is fresh and the build is deterministic", async () => {
  const first = serialize(await buildSearchIndex());
  const second = serialize(await buildSearchIndex());
  assert.equal(first, second);
  assert.equal(
    first,
    committedText,
    "Run node scripts/build-search-index.mjs and commit the result",
  );
});

test("the index stays small and ids are unique", () => {
  assert.ok(index.records.length <= 2500, `${index.records.length} records`);
  const gzip = gzipSync(committedText, { level: 9 }).length;
  assert.ok(gzip <= 50 * 1024, `${gzip} bytes gzip`);
  const ids = index.records.map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const record of index.records) {
    assert.ok(record.type in SEARCH_TYPES, record.id);
    assert.ok(record.label.trim(), record.id);
    assert.ok(record.targets.length > 0, record.id);
  }
  // 193 Member States, each with at least one data view.
  assert.equal(
    index.records.filter((record) => record.type === "memberState").length,
    193,
  );
});

/** Components reachable from a page through @/components imports. */
function reachableComponents(route) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file) || !fs.existsSync(file)) return;
    seen.add(file);
    const source = fs.readFileSync(file, "utf8");
    for (const [, name] of source.matchAll(
      /from "@\/components\/([A-Za-z/]+)"/g,
    ))
      visit(`src/components/${name}.tsx`);
  };
  visit(`src/app${route}/page.tsx`);
  return [...seen];
}

const HASH_CONSTANTS = {
  "pko-mission": /PEACEKEEPING_SIDEBAR_HASH = "pko-mission"/,
};

test("every drawer kind is a hash that a component of its page reads", () => {
  const peacekeeping = fs.readFileSync("src/lib/peacekeepingBudget.ts", "utf8");
  for (const kind of DRAWER_KINDS) {
    const { route, hash } = DRAWERS[kind];
    assert.ok(
      fs.existsSync(`src/app${route}/page.tsx`),
      `${kind}: no page at ${route}`,
    );
    assert.ok(isRouteEnabled(route), `${kind}: ${route} disabled in full`);
    const literal = new RegExp(`hashPrefix(: |=)"${hash}"`);
    const found = reachableComponents(route).some((file) => {
      const source = fs.readFileSync(file, "utf8");
      return (
        literal.test(source) ||
        (HASH_CONSTANTS[hash] &&
          HASH_CONSTANTS[hash].test(peacekeeping) &&
          source.includes("PEACEKEEPING_SIDEBAR_HASH"))
      );
    });
    assert.ok(found, `${kind}: no component of ${route} reads #${hash}=`);
  }
});

/** Independent check that the page can open each value with its default data. */
function resolvers() {
  const names = (rows) => new Set(rows.map((row) => row.name));
  const entitySpending = new Set(
    defaultFile("entitySpending", "entity-spending").map((row) => row.entity),
  );
  const personnelOrgs = new Set(
    defaultFile("personnel", "personnel").organizations.map((row) => row.org),
  );
  const donors = defaultFile("donors", "donors");
  const countries = new Set(
    defaultFile("countryExpenses", "country-expenses").map((row) => row.iso3),
  );
  const goals = new Set(
    read("public/data/sdgs.json").map((g) => String(g.number)),
  );
  const functions = new Set(UN_FUNCTIONS.map((item) => item.key));
  const funds = read("public/data/pooled-funds.json").funds;
  const overview = new Set(
    defaultFile("secretariatOverview", "secretariat-overview").entities.map(
      (entity) => entity.code,
    ),
  );
  const ppb = new Set(
    defaultFile("budgetPpb", "budget-ppb-expenditure").nodes.map((n) => n.id),
  );
  const rb = names(
    defaultFile("regularBudgetContributors", "regular-budget-contributors")
      .contributors,
  );
  const pkoYear = manifest.budgetPko.default;
  const missions = new Set(
    defaultFile("budgetPko", "budget-pko-expenditure")
      .nodes.filter((node) => node.kind === "mission")
      .map((node) => node.id),
  );
  const pko = names(
    defaultFile("peacekeepingContributors", "peacekeeping-contributors")
      .contributors,
  );
  const trustFunds = new Set(
    defaultFile("budgetTrustFunds", "budget-trust-funds").nodes.map(
      (n) => n.id,
    ),
  );
  const tf = names(
    defaultFile("trustFundContributors", "trust-fund-contributors")
      .contributors,
  );
  const yearOf = (dataset) => manifest[dataset].default;
  return {
    organization: (v, y) =>
      entitySpending.has(v) && y === yearOf("entitySpending"),
    personnel: (v) => {
      const match = v.match(/^org\|(.+)\|all@(\d{4})$/);
      return (
        Boolean(match) &&
        personnelOrgs.has(match[1]) &&
        Number(match[2]) === yearOf("personnel")
      );
    },
    donor: (v, y) => Object.hasOwn(donors, v) && y === yearOf("donors"),
    country: (v, y) => countries.has(v) && y === yearOf("countryExpenses"),
    goal: (v, y) => goals.has(v) && y === yearOf("sdgExpenses"),
    function: (v) => functions.has(v),
    pooledFund: (v) => Object.hasOwn(funds, v),
    secretariatEntity: (v) => overview.has(v),
    budget: (v) => ppb.has(v),
    regularBudgetContributor: (v) => rb.has(v),
    peacekeepingMission: (v) => {
      const [code, metric, year] = v.split("|");
      return (
        missions.has(code) &&
        metric === "expenditure" &&
        Number(year) === pkoYear
      );
    },
    peacekeepingContributor: (v) => pko.has(v),
    trustFund: (v) => trustFunds.has(v),
    trustFundContributor: (v) => tf.has(v),
  };
}

test("every target resolves to an enabled page and an existing drawer value", () => {
  const resolve = resolvers();
  const faqs = read("src/lib/notes/generated/notes.json");
  assert.deepEqual(Object.keys(resolve).sort(), [...DRAWER_KINDS].sort());
  for (const record of index.records) {
    for (const target of record.targets) {
      const link = toLinkTarget(target);
      const href = deepLinkHref(link);
      const route = href.split(/[?#]/)[0];
      assert.ok(href.startsWith("/") && route.endsWith("/"), href);
      assert.ok(isRouteEnabled(route), `${record.id}: ${route} disabled`);
      assert.ok(
        fs.existsSync(path.join("src/app", route, "page.tsx")),
        `${record.id}: no page for ${href}`,
      );
      if ("page" in link) {
        if (link.anchor) {
          const id = link.anchor.replace(/^faq-/, "");
          assert.equal(faqs[id]?.kind, "faq", `${record.id}: ${href}`);
        }
        continue;
      }
      assert.ok(
        resolve[link.drawer](link.value, link.year),
        `${record.id}: ${link.drawer} cannot open ${link.value} (${link.year ?? "default year"})`,
      );
    }
  }
});

test("deepLinkHref keeps the trailing slash and puts ?year= only where read", () => {
  assert.equal(
    deepLinkHref({ drawer: "organization", value: "WFP", year: 2025 }),
    "/system/organizations/?year=2025#entity=WFP",
  );
  assert.equal(
    deepLinkHref({
      drawer: "regularBudgetContributor",
      value: "Côte d'Ivoire",
    }),
    "/secretariat/programme-budget/contributors/#regular-budget-contributor=C%C3%B4te%20d'Ivoire",
  );
  assert.equal(
    deepLinkHref({ page: "/about/faq", anchor: "faq-total-un-cost" }),
    "/about/faq/#faq-total-un-cost",
  );
  assert.equal(
    deepLinkHref({ drawer: "secretariatEntity", value: "DPO", year: 2024 }),
    "/secretariat/?year=2024#secretariat-entity=DPO",
  );
  assert.throws(() =>
    deepLinkHref({ drawer: "trustFund", value: "x", year: 2025 }),
  );
});

const prepared = prepare(index.records);
const top = (query) => search(prepared, query)[0]?.records[0];

test("matcher: acronym, diacritics, section numbers and ISO codes", () => {
  assert.equal(fold("Côte d’Ivoire"), "cote divoire");
  assert.equal(top("WFP")?.id, "org:WFP");
  assert.equal(top("wfp")?.id, "org:WFP");
  assert.equal(top("cote")?.label, "Côte d'Ivoire");
  assert.equal(top("Section 3")?.id, "ppb:section-3");
  assert.equal(top("DEU")?.id, "ms:DEU");
  assert.equal(top("germ")?.id, "ms:DEU");
  assert.equal(top("SDG 4")?.id, "sdg:4");
  assert.equal(top("united kingdom")?.id, "ms:GBR");
  assert.deepEqual(search(prepared, "   "), []);
});

test("matcher ranks exact code over prefix over word start over substring", () => {
  const records = [
    { id: "a", type: "page", label: "Xylophone fund", targets: [] },
    { id: "b", type: "page", label: "Fund for xylo", targets: [] },
    { id: "c", type: "page", label: "Big funds", code: "XY", targets: [] },
    { id: "d", type: "page", label: "Paxylo", targets: [] },
  ];
  const order = search(prepare(records), "xyl")[0].records.map((r) => r.id);
  assert.deepEqual(order, ["a", "b", "d"]);
  const code = search(prepare(records), "xy")[0].records.map((r) => r.id);
  assert.deepEqual(code, ["c", "a", "b"]);
});

test("pages answer common words; questions never outrank real items", () => {
  assert.equal(top("pooled funds")?.id, "page:/system/pooled-funds");
  assert.equal(
    top("honour roll")?.id,
    "page:/secretariat/programme-budget/contributors",
  );
  assert.equal(top("regular budget")?.id, "page:/secretariat/programme-budget");
  assert.equal(top("arrears")?.type, "page");
  const ocha = search(prepared, "OCHA pooled funds").flatMap((g) => g.records);
  assert.ok(ocha.some((r) => r.id === "page:/system/pooled-funds"));
  assert.ok(ocha.some((r) => r.id === "fund:HCF10"));
  for (const query of ["regular budget", "pooled", "assessments", "trust"]) {
    const groups = search(prepared, query);
    assert.notEqual(groups[0].type, "question", query);
  }
});

test("inside-word matches need 3 characters", () => {
  const records = prepare([
    { id: "a", type: "page", label: "Paxylo", targets: [] },
  ]);
  assert.deepEqual(search(records, "xy"), []);
  assert.equal(search(records, "xyl")[0].records[0].id, "a");
});
