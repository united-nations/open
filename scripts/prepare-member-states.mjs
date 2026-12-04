// Crosswalk of the 193 Member States: one name (the UN Secretariat's
// regular-budget list), ISO 3166 codes, and the other spellings that Open UN
// datasets use. Used by the Member State profile.
//
// Usage (from the repository root):
//   node scripts/prepare-member-states.mjs <world-map.geojson>
// The geojson is the UN Geospatial world map that UN Results tracks
// (results/public/data/world-map.geojson); only its ISO2/ISO3 pairs are read.
// Sources and rules:
// - names: public/data/regular-budget-contributors-<latest>.json (193);
// - ISO2: public/data/ceb-assessments-<latest>.json, contributor id
//   "C01:<ISO2>", matched by exact name (CEB uses the same names);
// - ISO3: the ISO2/ISO3 pair of the world map;
// - aliases: the four names that peacekeeping-contributors-2025.json uses
//   (its export lost the name normalization; 2022 matches exactly).
// Every Member State must resolve; the script throws otherwise.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const mapFile = process.argv[2];
assert(mapFile, "Usage: node scripts/prepare-member-states.mjs <world-map.geojson>");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const sha = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");

const manifest = read("public/data/manifest.json");
const rbFile = `public/data/regular-budget-contributors-${manifest.regularBudgetContributors.default}.json`;
const cebFile = `public/data/ceb-assessments-${manifest.cebAssessments.default}.json`;
const names = read(rbFile).contributors.map((row) => row.name);
assert.equal(names.length, 193, "The regular-budget list must have 193 names");

const iso2ByName = new Map();
for (const row of read(cebFile).contributors) {
  const match = /^C01:([A-Z]{2})$/.exec(row.id);
  if (match) iso2ByName.set(row.name, match[1]);
}
const iso3ByIso2 = new Map();
for (const feature of read(mapFile).features) {
  const { ISO2, ISO3 } = feature.properties;
  if (ISO2 && ISO3) iso3ByIso2.set(ISO2, ISO3);
}

const PKO_2025 = {
  "Bahamas (The)": "Bahamas",
  "Czech Republic": "Czechia",
  "United Kingdom": "United Kingdom of Great Britain and Northern Ireland",
  Vietnam: "Viet Nam",
};
const aliasesOf = new Map();
for (const [alias, name] of Object.entries(PKO_2025)) {
  assert(names.includes(name), `Alias target ${name} is not a Member State`);
  aliasesOf.set(name, [...(aliasesOf.get(name) ?? []), alias]);
}

const memberStates = names
  .map((name) => {
    const iso2 = iso2ByName.get(name);
    assert(iso2, `No ISO2 for ${name} in ${cebFile}`);
    const iso3 = iso3ByIso2.get(iso2);
    assert(iso3, `No ISO3 for ${name} (${iso2}) in ${mapFile}`);
    return { name, iso2, iso3, aliases: aliasesOf.get(name) ?? [] };
  })
  .sort((a, b) => a.name.localeCompare(b.name));
assert.equal(new Set(memberStates.map((row) => row.iso3)).size, 193);

writeFileSync(
  "src/data/member-states.json",
  `${JSON.stringify(
    {
      preparedAt: new Date().toISOString(),
      sources: {
        names: { file: rbFile, sha256: sha(rbFile) },
        iso2: { file: cebFile, sha256: sha(cebFile) },
        iso3: { file: "UN Geospatial world map (UN Results copy)", sha256: sha(mapFile) },
      },
      aliasNote:
        "aliases: spellings in peacekeeping-contributors-2025.json; map them to the name, never sum by a guessed match.",
      memberStates,
    },
    null,
    2,
  )}\n`,
);
console.log(`Wrote ${memberStates.length} Member States.`);
