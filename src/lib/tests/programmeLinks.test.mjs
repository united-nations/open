// The programme links (public/data/programme-links-2027.json, made by
// scripts/prepare-programme-links.mjs from the results.un.org table) are
// unchanged since the script wrote them, and panels find the links of
// sections, budget units and subprogrammes in any year.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const {
  programmeLinksContent,
  programmeLinksOf,
  entityProgrammeLinks,
  budgetAncestors,
  mandateScopeLabel,
  subprogrammeNameKey,
} = await moduleAt("src/lib/programmeLinks.ts");

const json = (file) =>
  JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));
const links = json("programme-links-2027.json");
const sha = (text) => createHash("sha256").update(text).digest("hex");

const lookup = (file) => {
  const nodes = json(file).nodes;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return (id) => {
    const node = byId.get(id);
    assert.ok(node, `${file}: no node ${id}`);
    return programmeLinksOf(links, node, budgetAncestors(node, byId));
  };
};

test("the file matches its recorded content hash", () => {
  assert.equal(
    sha(programmeLinksContent(links)),
    links.contentSha256,
    "edited by hand? run scripts/prepare-programme-links.mjs",
  );
  assert.match(links.source.sha256, /^[0-9a-f]{64}$/);
});

test("the table was made from this repository's 2025 expenditure file", () => {
  const nodes = new Set(
    json("budget-ppb-expenditure-2025.json").nodes.map((node) => node.id),
  );
  for (const [id, rowKey] of Object.entries(links.byNode)) {
    assert.ok(nodes.has(id), id);
    assert.ok(links.rows[rowKey], `${id}: ${rowKey}`);
  }
  for (const rowKey of [
    ...Object.values(links.byKey),
    ...Object.values(links.byEntityCode),
  ])
    assert.ok(links.rows[rowKey], rowKey);
});

test("2025 nodes: a node gets the row of its own level", () => {
  const find = lookup("budget-ppb-expenditure-2025.json");
  // Section 2 has a section row and an office row (DGACM).
  const section2 = find("section-2");
  assert.equal(section2.level, "section");
  assert.equal(section2.mandates.length, 1);
  assert.match(section2.results.href, /^https:\/\/results\.un\.org\//);
  const dppa = find(
    "section-3~department-of-political-and-peacebuilding-affairs",
  );
  assert.equal(dppa.level, "office");
  // Section 3 is printed in several fascicles: one mandate scope each.
  const section3 = find("section-3");
  assert.deepEqual(
    section3.mandates.map((m) => mandateScopeLabel(m.label)),
    [
      "Section 3",
      "Section 3 (Add.2)",
      "Section 3 (Add.3)",
      "Section 3 (Add.4)",
    ],
  );
  // Parts and the whole have no links.
  assert.equal(find("part-II"), null);
});

test("other years: the same node id, else the same section, unit, kind, code and name", () => {
  const find = lookup("budget-ppb-approved-2020.json");
  assert.equal(find("section-2").level, "section");
  const nodes = json("budget-ppb-approved-2020.json").nodes;
  const subprogrammes = nodes.filter((node) => node.kind === "subprogramme");
  const matched = subprogrammes.filter((node) => find(node.id));
  // The ids of 2020 match fewer 2025 nodes than the keys do.
  const byId = subprogrammes.filter((node) => links.byNode[node.id]);
  assert.ok(matched.length > byId.length, `${matched.length}/${byId.length}`);
});

test("an unmatched node has no links; keys carry the subprogramme name", () => {
  // Without the name, UN-Habitat subprogramme 3 was ambiguous in 2025.
  for (const key of Object.keys(links.byKey))
    if (key.startsWith("subprogramme|"))
      assert.equal(key.split("|").length, 5, key);
  const node = {
    id: "section-99~nothing~x",
    parentId: null,
    tier: "detail",
    kind: "subprogramme",
    code: "1",
    label: "x",
    amount: 0,
    basis: "printed",
  };
  assert.equal(programmeLinksOf(links, node, []), null);
});

test("a subprogramme with the same number but another name gets no links", () => {
  const nodes = json("budget-ppb-expenditure-2025.json").nodes;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const node = nodes.find(
    (item) => item.kind === "subprogramme" && links.byNode[item.id],
  );
  const ancestors = budgetAncestors(node, byId);
  const renamed = { ...node, id: `${node.id}-renamed`, label: "Another name" };
  assert.equal(programmeLinksOf(links, renamed, ancestors), null);
  const renumbered = {
    ...node,
    id: `${node.id}-renamed`,
    label: `Subprogramme ${node.code}. ${node.label.toUpperCase()}`,
  };
  assert.equal(
    programmeLinksOf(links, renumbered, ancestors),
    links.rows[links.byNode[node.id]],
  );
  assert.equal(
    subprogrammeNameKey("Sub-programme 3: Peace & Security"),
    "peace and security",
  );
});

test("overview entities by code", () => {
  assert.equal(entityProgrammeLinks(links, "DPPA").level, "office");
  assert.equal(entityProgrammeLinks(links, "dppa").level, "office");
  assert.equal(entityProgrammeLinks(links, "NO-SUCH-ENTITY"), null);
});
