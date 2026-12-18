import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { test } from "node:test";
import profiles from "../../../config/features.json" with { type: "json" };
import notes from "../notes/generated/notes.json" with { type: "json" };

// Staff data (CEB Human Resources Statistics) shows only on the extended variant.

test("staff is an extended-only feature; its gates name real things", async () => {
  assert.equal(profiles.landing.staff, false);
  assert.equal(profiles.public.staff, false);
  assert.equal(profiles.extended.staff, true);
  const drawers = await moduleDrawers();
  for (const [drawer, feature] of Object.entries(profiles.drawers)) {
    assert.ok(drawer in drawers, `drawer ${drawer}`);
    assert.ok(feature in profiles.extended, feature);
  }
  for (const [id, feature] of Object.entries(profiles.notes)) {
    assert.ok(id in notes, `note ${id} (run pnpm notes after a rename)`);
    assert.ok(feature in profiles.extended, feature);
  }
  const manifest = JSON.parse(
    fs.readFileSync("public/data/manifest.json", "utf8"),
  );
  for (const [feature, keys] of Object.entries(profiles.manifestKeys)) {
    assert.ok(feature in profiles.extended, feature);
    // The source manifest stays complete; the export step removes the keys.
    for (const key of keys) assert.ok(key in manifest, `manifest ${key}`);
  }
  for (const [feature, patterns] of Object.entries(profiles.dataFiles)) {
    assert.ok(feature in profiles.extended, feature);
    for (const pattern of patterns) {
      const [dir, name] = [
        pattern.slice(0, pattern.lastIndexOf("/")),
        pattern.slice(pattern.lastIndexOf("/") + 1),
      ];
      const re = new RegExp(
        `^${name.replace(/\./g, "\\.").replace(/\*/g, ".*")}$`,
      );
      assert.ok(
        fs.readdirSync(`public/${dir}`).some((file) => re.test(file)),
        `public/${pattern}`,
      );
    }
  }
});

async function moduleDrawers() {
  const { moduleAt } = await import("./moduleAt.mjs");
  return (await moduleAt("src/lib/deepLinks.ts")).DRAWERS;
}

/** Runs in a child process: featureFlags reads the variant at import. */
function inVariant(variant, code) {
  return JSON.parse(
    execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, NEXT_PUBLIC_SITE_VARIANT: variant },
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
}

const SEARCH = `
  import fs from 'node:fs';
  import { moduleAt } from './src/lib/tests/moduleAt.mjs';
  const flags = await moduleAt('src/lib/featureFlags.ts');
  const { isRouteEnabled } = await moduleAt('src/lib/navigation.ts');
  const { enabledRecords } = await moduleAt('src/lib/search/index.ts');
  const { faqGroups } = await moduleAt('src/lib/notes/public.ts');
  const { chartQuestions } = await moduleAt('src/lib/notes/shorts.ts');
  const index = JSON.parse(fs.readFileSync('public/data/search-index.json', 'utf8'));
  const records = enabledRecords(index.records, {
    route: isRouteEnabled, drawer: flags.isDrawerEnabled, note: flags.isNoteEnabled });
  console.log(JSON.stringify({
    staff: flags.SHOW_STAFF,
    drawers: [...new Set(records.flatMap((r) => r.targets.map((t) => t[0])))],
    faqs: records.filter((r) => r.type === 'question').map((r) => r.id),
    faqPage: faqGroups().flatMap((g) => g.faqs.map((f) => f.id)),
    personnelQuestions: chartQuestions('personnel').map((q) => q.id),
  }));
`;

test("the preview search index has no staff drawer and no staff FAQ", () => {
  const preview = inVariant("public", SEARCH);
  assert.equal(preview.staff, false);
  assert.ok(!preview.drawers.includes("personnel"));
  assert.ok(preview.drawers.includes("organization"));
  for (const id of Object.keys(profiles.notes)) {
    assert.ok(!preview.faqs.includes(`faq:${id}`), id);
    assert.ok(!preview.faqPage.includes(id), id);
  }
  assert.deepEqual(preview.personnelQuestions, []);
  assert.ok(preview.faqPage.length > 5);
});

test("the full search index keeps the staff drawer and FAQ", () => {
  const full = inVariant("extended", SEARCH);
  assert.equal(full.staff, true);
  assert.ok(full.drawers.includes("personnel"));
  // Both profiles show the same questions while there are no staff FAQs.
  const preview = inVariant("public", SEARCH);
  assert.deepEqual(full.faqPage, preview.faqPage);
});

test("no preview page source names the HR dataset outside gated code", () => {
  // Every file that renders staff data imports the flag (or is only
  // reached through a file that does).
  const gated = [
    "src/components/OrganizationsOverview.tsx",
    "src/components/LocationsMap.tsx",
    "src/app/system/organizations/page.tsx",
    "src/app/system/locations/page.tsx",
    "src/app/about/page.tsx",
    "src/components/PageSources.tsx",
    "src/lib/pageFooters.ts",
  ];
  for (const file of gated)
    assert.match(
      fs.readFileSync(file, "utf8"),
      /SHOW_STAFF|StaffExpandableCard/,
      file,
    );
  const importers = execFileSync(
    "grep",
    ["-rlE", 'from "@/components/(Personnel|LocationStaffMap)', "src"],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .filter(
      (file) => !/src\/components\/(Personnel|LocationStaffMap)/.test(file),
    );
  assert.deepEqual(importers.sort(), [
    "src/app/system/organizations/page.tsx",
    "src/components/LocationsMap.tsx",
    "src/components/OrganizationsOverview.tsx",
  ]);
});

const TRUST_FUNDS = `
  import fs from 'node:fs';
  import { moduleAt } from './src/lib/tests/moduleAt.mjs';
  const flags = await moduleAt('src/lib/featureFlags.ts');
  const { isRouteEnabled } = await moduleAt('src/lib/navigation.ts');
  const { enabledRecords } = await moduleAt('src/lib/search/index.ts');
  const { trustFundReportingData } = await moduleAt('src/lib/trustFundReporting.ts');
  const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json', 'utf8'));
  const openable = new Set();
  for (const year of manifest.budgetTrustFunds.years) {
    const data = JSON.parse(fs.readFileSync('public/data/budget-trust-funds-' + year + '.json', 'utf8'));
    for (const node of trustFundReportingData(data).nodes) openable.add(node.id);
  }
  const index = JSON.parse(fs.readFileSync('public/data/search-index.json', 'utf8'));
  const records = enabledRecords(index.records, {
    route: isRouteEnabled, drawer: flags.isDrawerEnabled, note: flags.isNoteEnabled });
  const targets = records.flatMap((r) => r.targets.filter((t) => t[0] === 'trustFund'));
  console.log(JSON.stringify({
    count: targets.length,
    dead: targets.filter((t) => !openable.has(t[1])).map((t) => t[1]),
  }));
`;

test("every trust-fund search target opens on the page, in public and extended", () => {
  for (const variant of ["public", "extended"]) {
    const result = inVariant(variant, TRUST_FUNDS);
    assert.ok(result.count > 100, variant);
    assert.deepEqual(result.dead, [], variant);
  }
});
