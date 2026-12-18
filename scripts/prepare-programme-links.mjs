// The programme links of the proposed programme budget 2027 (A/81/6): for
// each budget section, budget unit and subprogramme, the count of its
// mandates (mandates.un.org) and of its results (results.un.org), each with
// a link. results.un.org publishes the cross-site table; this script keeps
// the part that the panels of this site show (src/lib/programmeLinks.ts).
//
// Reads the table (a path or a URL; default the published one) and
// public/data/budget-ppb-expenditure-2025.json, whose node ids the table
// uses: the script stops if the table was made from another version of it.
// Writes public/data/programme-links-2027.json with the source sha256 and
// the sha256 of its own content (src/lib/tests/programmeLinks.test.mjs).
//
// Usage (from the repository root):
//   node scripts/prepare-programme-links.mjs [path-or-url]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { moduleAt } from "../src/lib/tests/moduleAt.mjs";

const SOURCE_URL = "https://results.un.org/data/programme-links-2027.json";
const EXPENDITURE = "public/data/budget-ppb-expenditure-2025.json";
const CROSSWALK = "public/data/secretariat-ppb-crosswalk.json";
const OUTPUT = "public/data/programme-links-2027.json";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const input = process.argv[2] ?? SOURCE_URL;
const bytes = /^https?:\/\//.test(input)
  ? Buffer.from(
      await fetch(input).then((response) => {
        if (!response.ok) throw new Error(`${input}: HTTP ${response.status}`);
        return response.arrayBuffer();
      }),
    )
  : readFileSync(input);
const source = JSON.parse(bytes);
assert.equal(source.edition, 2027);

const expenditureBytes = readFileSync(EXPENDITURE);
assert.equal(
  source.sources.expenditure.sha256,
  sha(expenditureBytes),
  `The table was made from another ${EXPENDITURE}; its node ids may differ.`,
);
const nodes = JSON.parse(expenditureBytes).nodes;
const byId = new Map(nodes.map((node) => [node.id, node]));

const { programmeLinkKey, budgetAncestors, programmeLinksContent } =
  await moduleAt("src/lib/programmeLinks.ts");

const rows = {};
for (const [key, row] of Object.entries(source.rows)) {
  assert.ok(["section", "office", "subprogramme"].includes(row.level), key);
  assert.ok(row.results && Number.isInteger(row.results.count), key);
  rows[key] = {
    level: row.level,
    mandates: row.mandates.map(({ count, href, label }) => {
      assert.ok(Number.isInteger(count) && href && label, key);
      return { count, href, label };
    }),
    results: { count: row.results.count, href: row.results.href },
  };
}

// One row per node: the row of the node's own level where there are several
// (a section with one entity has a section row and an office row).
const levelOf = (node) =>
  node.tier === "section"
    ? "section"
    : node.tier === "budget_unit"
      ? "office"
      : node.kind === "subprogramme"
        ? "subprogramme"
        : null;
const byNode = {};
for (const [id, keys] of Object.entries(source.byOpenNode)) {
  const node = byId.get(id);
  assert.ok(node, `${id} is not in ${EXPENDITURE}`);
  for (const key of keys) assert.ok(rows[key], `${id}: no row ${key}`);
  const own = keys.filter((key) => rows[key].level === levelOf(node));
  const chosen = own.length === 1 ? own : keys;
  assert.equal(chosen.length, 1, `${id}: rows ${keys.join(", ")}`);
  byNode[id] = chosen[0];
}

// Match keys for other years and stages (a subprogramme key includes its
// name, so a renumbered subprogramme does not get the links of another one).
// A key that 2025 nodes with
// different rows share, or a node without links shares (e.g. subprogramme 1
// of UNEP executive direction and subprogramme 1 of its programme of work),
// is ambiguous and left out.
const candidates = new Map();
for (const node of nodes) {
  const key = programmeLinkKey(node, budgetAncestors(node, byId));
  if (!key) continue;
  (candidates.get(key) ?? candidates.set(key, new Set()).get(key)).add(
    byNode[node.id] ?? null,
  );
}
const byKey = {};
const ambiguous = [];
for (const [key, rowKeys] of [...candidates].sort(([a], [b]) =>
  a.localeCompare(b),
)) {
  if (rowKeys.has(null)) {
    if (rowKeys.size > 1) ambiguous.push(key);
  } else if (rowKeys.size === 1) byKey[key] = [...rowKeys][0];
  else ambiguous.push(key);
}

// Entity codes: the office code of each office row, then the overview
// entities that the 2025 crosswalk matches to one budget unit.
const byEntityCode = {};
const addCode = (code, rowKey) => {
  const upper = code.toUpperCase();
  assert.ok(
    !byEntityCode[upper] || byEntityCode[upper] === rowKey,
    `${upper}: ${byEntityCode[upper]} and ${rowKey}`,
  );
  byEntityCode[upper] = rowKey;
};
for (const [key, row] of Object.entries(source.rows))
  if (row.level === "office" && row.officeCode) addCode(row.officeCode, key);
const crosswalk = JSON.parse(readFileSync(CROSSWALK, "utf8")).years["2025"];
assert.equal(crosswalk.ppbFile, "budget-ppb-expenditure-2025.json");
for (const [code, entry] of Object.entries(crosswalk.entities)) {
  if (entry.match !== "unit" || !byNode[entry.unit]) continue;
  if (rows[byNode[entry.unit]].level !== "office") continue;
  if (!byEntityCode[code.toUpperCase()]) addCode(code, byNode[entry.unit]);
}

const output = {
  edition: 2027,
  document: "A/81/6",
  about:
    "Mandates and results of each section, budget unit and subprogramme of the proposed programme budget for 2027 (A/81/6), by node id of budget-ppb-expenditure-2025.json. Mandate counts can overlap between levels and must not be added up.",
  source: { url: SOURCE_URL, sha256: sha(bytes) },
  contentSha256: "",
  rows,
  byNode,
  byKey,
  byEntityCode,
};
output.contentSha256 = sha(programmeLinksContent(output));
writeFileSync(OUTPUT, JSON.stringify(output) + "\n");
console.log(
  `${OUTPUT}: ${Object.keys(rows).length} rows, ${Object.keys(byNode).length} nodes, ${Object.keys(byKey).length} match keys (${ambiguous.length} ambiguous left out: ${ambiguous.join(", ")}), ${Object.keys(byEntityCode).length} entity codes`,
);
