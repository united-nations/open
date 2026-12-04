// Snapshot of the sister sites' programme structure, for the "Across the
// sites" links on the programme budget page (Open UN -> Mandates, Results).
// Results and the Mandates prototype do the same in the other direction
// (results/scripts/prepare-secretariat-mandates.mjs and
// mandates/website/scripts/prepare-results-programmes.mjs).
//
// Usage (from the repository root):
//   node scripts/prepare-sister-programmes.mjs <results-root> [--mandates <file>]
// Reads <results-root>/data/ppb-2027.json, the Mandate Registry API
// (https://mandates.un.org/api/v1/programmes, or a saved copy) and
// public/data/budget-ppb-expenditure-2025.json, and writes
// src/data/sister-programmes-2027.json with the digest of each source.
// Keys are Open UN budget node ids. Matching is exact (same section, same
// office, same subprogramme number and title, after removing a footnote
// letter that a twin row proves); anything not matched exactly once gets
// no link, never a guessed one.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const resultsRoot =
  args.find(
    (arg, index) => !arg.startsWith("--") && args[index - 1] !== "--mandates",
  ) ?? "../results";
const mandatesUrl = "https://mandates.un.org/api/v1/programmes";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

const resultsFile = "data/ppb-2027.json";
const resultsBytes = readFileSync(resolve(resultsRoot, resultsFile));
const results = JSON.parse(resultsBytes);
const openFile = "public/data/budget-ppb-expenditure-2025.json";
const openBytes = readFileSync(openFile);
const open = JSON.parse(openBytes);
const mandatesInput = option("--mandates");
const mandatesBytes = mandatesInput
  ? readFileSync(mandatesInput)
  : Buffer.from(
      await fetch(mandatesUrl, { signal: AbortSignal.timeout(60000) }).then(
        (response) => {
          if (!response.ok)
            throw new Error(`Registry API returned ${response.status}`);
          return response.text();
        },
      ),
    );
const mandates = JSON.parse(mandatesBytes);

assert.equal(results.edition, 2027, "Unexpected Results budget edition");
assert.equal(
  open.meta.edition,
  results.edition,
  "Open and Results editions differ",
);
assert.equal(
  mandates.budgetVersion.ppb_year,
  results.edition,
  "Registry and Results budget cycles differ",
);

const normalize = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const baseSection = (value) =>
  /^(\d+[A-Z]?)/i.exec(value ?? "")?.[1]?.toUpperCase();
const stripProgramme = (value) =>
  String(value ?? "").replace(/^Sub-?programme\s+\d+\s*[.:–—-]?\s*/i, "");

// The alias table of results/scripts/prepare-secretariat-mandates.mjs:
// Results entity id -> registry (systemchart) names of that entity.
const aliases = {
  "asm-aqmt": ["ASMT"],
  eo: ["Ethics Office", "UNEO"],
  ombud: ["UNOMS"],
  sweo: ["UNSDG-SWEO", "UNSDG SWEO"],
  "osrsg-caac": ["SRSG-CAAC"],
  "osrsg-svc": ["SRSG-SVC"],
  "osrsg-vac": ["SRSG-VAC"],
  unyo: ["UN Youth"],
  rcs: ["RC system"],
  "gom-cyprus": ["OSASG-Cyprus"],
};

// ---- Results index -------------------------------------------------------
const resultsByKey = new Map();
for (const entity of results.entities) {
  for (const key of [
    entity.id,
    entity.code,
    entity.name,
    ...entity.overview.map((section) => section.name),
    ...(aliases[entity.id] ?? []),
  ]
    .map(normalize)
    .filter(Boolean)) {
    const set = resultsByKey.get(key) ?? new Set();
    set.add(entity);
    resultsByKey.set(key, set);
  }
}
const resultsEntity = (owner) => {
  const found = new Set(
    [owner.acronym, owner.name]
      .map(normalize)
      .filter(Boolean)
      .flatMap((key) => [...(resultsByKey.get(key) ?? [])]),
  );
  return found.size === 1 ? [...found][0] : undefined;
};

// ---- Mandate Registry rows (programme budget stream only) ---------------
const rows = mandates.rows
  .map((row) => {
    const path = JSON.parse(row.id);
    const scope = Object.fromEntries(
      Array.from({ length: path.length / 2 }, (_, index) => [
        path[index * 2],
        path[index * 2 + 1],
      ]),
    );
    assert(Number.isInteger(row.count) && row.count >= 0);
    return {
      ...row,
      scope,
      programme: scope.subprogramme ? JSON.parse(scope.subprogramme) : null,
    };
  })
  .filter((row) => row.scope.stream === "ppb");
const registryCodes = new Set(
  rows.filter((row) => row.kind === "entity").map((row) => row.scope.entity),
);
const query = (row) => {
  const params = new URLSearchParams({
    ppb_version: mandates.budgetVersion.slug,
    budget_document: "ppb",
    cited: "1",
    group: "0",
  });
  if (row.scope.section) params.set("section", row.scope.section);
  if (row.scope.entity) params.set("entity", row.scope.entity);
  if (row.programme) params.set("subprogramme", row.programme[1]);
  return params.toString();
};
const mandatesEntry = (row) => ({ count: row.count, query: query(row) });
const preferCited = (matches) => {
  const cited = matches.filter((row) => row.citationAvailable !== false);
  return cited.length ? cited : matches;
};
const matchesOwner = (row, owner) =>
  normalize(row.scope.entity) === normalize(owner.acronym) ||
  normalize(row.detail) === normalize(owner.name);
/** The registry row of an office in a section: exact section first (the
 * registry lists "3" and "3 (Add.n)" separately). */
const mandatesEntityRow = (section, owner) => {
  const inSection = rows.filter(
    (row) =>
      row.kind === "entity" &&
      baseSection(row.scope.section) === section &&
      matchesOwner(row, owner),
  );
  const exact = inSection.filter((row) => row.scope.section === section);
  const matches = preferCited(exact.length ? exact : inSection);
  return matches.length === 1 ? matches[0] : undefined;
};

// ---- Open budget tree ----------------------------------------------------
const byId = new Map(open.nodes.map((node) => [node.id, node]));
const ancestry = (node) => {
  const chain = [];
  for (let current = node; current; current = byId.get(current.parentId))
    chain.push(current);
  return chain;
};
const sectionOf = (node) =>
  ancestry(node).find((item) => item.tier === "section");
const ownerOf = (node) => ancestry(node).find((item) => item.entity)?.entity;

// Footnote letters. The source tables print footnote markers as a trailing
// letter ("…emergency responsea"). Only a twin proves one: another
// subprogramme of the same office with the same number whose title is this
// title without its last letter (OCHA prints its regular-budget and
// extrabudgetary rows separately, one of them with the marker). Titles
// without such a twin are kept as printed.
const ownerNode = (node) => ancestry(node).find((item) => item.entity);
const cleanTitle = (node) => {
  if (!/[a-z]$/.test(node.label)) return node.label;
  const owner = ownerNode(node);
  const twin = open.nodes.find(
    (item) =>
      item !== node &&
      item.kind === "subprogramme" &&
      !item.entity &&
      item.code === node.code &&
      ownerNode(item) === owner &&
      item.label === node.label.slice(0, -1),
  );
  return twin ? twin.label : node.label;
};

const snapshot = {
  edition: results.edition,
  sources: {
    results: {
      repository: "https://github.com/united-nations/results",
      file: resultsFile,
      sha256: sha(resultsBytes),
    },
    mandates: {
      url: mandatesUrl,
      budgetVersion: mandates.budgetVersion.slug,
      sha256: sha(mandatesBytes),
    },
    open: { file: openFile, sha256: sha(openBytes) },
  },
  preparedAt: new Date().toISOString(),
  countDefinition:
    "Mandates: distinct documents cited at the registry budget location, including its subtree. Counts of different locations may overlap and must not be added.",
  offices: {},
  subprogrammes: {},
  unmatched: { results: [], mandates: [] },
};

// Offices: every node that carries an owning entity (sections, budget
// units, missions). Keyed by node id.
for (const node of open.nodes.filter((item) => item.entity)) {
  const section = sectionOf(node)?.code;
  const owner = node.entity;
  const result = resultsEntity(owner);
  const registry = section ? mandatesEntityRow(section, owner) : undefined;
  snapshot.offices[node.id] = {
    code: owner.acronym ?? null,
    ...(result
      ? { results: { entityId: result.id }, priority: result.mainPriority }
      : {}),
    ...(registry ? { mandates: mandatesEntry(registry) } : {}),
    ...(owner.acronym && registryCodes.has(owner.acronym)
      ? { mandatesOffice: owner.acronym }
      : {}),
  };
  if (!result)
    snapshot.unmatched.results.push({
      node: node.id,
      office: owner.acronym ?? owner.name,
    });
}

// Subprogrammes of the programme of work (missions carry their own entity
// and are offices above).
for (const node of open.nodes.filter(
  (item) => item.kind === "subprogramme" && !item.entity,
)) {
  const section = sectionOf(node)?.code;
  const owner = ownerOf(node);
  const number = Number(node.code);
  const title = normalize(stripProgramme(cleanTitle(node)));
  const entry = {};
  const result = owner ? resultsEntity(owner) : undefined;
  const programme = result?.subprogrammes.filter(
    (item) =>
      item.number === number &&
      item.sections.some((part) => part.section === section) &&
      normalize(item.name) === title,
  );
  if (programme?.length === 1)
    entry.results = { entityId: result.id, programmeId: programme[0].id };
  else
    snapshot.unmatched.results.push({
      node: node.id,
      office: owner?.acronym ?? null,
      title: node.label,
      reason: result ? "no exact subprogramme" : "no Results office",
    });
  const candidates = rows.filter(
    (row) =>
      row.kind === "subprogramme" &&
      baseSection(row.scope.section) === section &&
      row.programme?.[0] === number &&
      normalize(stripProgramme(row.programme[1])) === title,
  );
  const scoped = owner
    ? candidates.filter((row) => matchesOwner(row, owner))
    : [];
  const registry = preferCited(scoped.length ? scoped : candidates);
  if (registry.length === 1) entry.mandates = mandatesEntry(registry[0]);
  else
    snapshot.unmatched.mandates.push({
      node: node.id,
      office: owner?.acronym ?? null,
      title: node.label,
      reason: registry.length
        ? "ambiguous registry scopes"
        : "no exact registry scope",
    });
  snapshot.subprogrammes[node.id] = entry;
}

const offices = Object.values(snapshot.offices);
const programmes = Object.values(snapshot.subprogrammes);
snapshot.summary = {
  offices: offices.length,
  officesWithResults: offices.filter((item) => item.results).length,
  officesWithMandates: offices.filter((item) => item.mandates).length,
  subprogrammes: programmes.length,
  subprogrammesWithResults: programmes.filter((item) => item.results).length,
  subprogrammesWithMandates: programmes.filter((item) => item.mandates).length,
};
mkdirSync("src/data", { recursive: true });
writeFileSync(
  "src/data/sister-programmes-2027.json",
  `${JSON.stringify(snapshot, null, 2)}\n`,
);
process.stdout.write(`${JSON.stringify(snapshot.summary)}\n`);
