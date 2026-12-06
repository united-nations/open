import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { srcAttrs, sourcesOn, withSources } = await moduleAt(
  "src/lib/sources/attrs.ts",
);
const { partsAttrs, partsId, readParts, checkParts, assertParts } =
  await moduleAt("src/lib/sources/parts.ts");
const { budgetNodeAggregate } = await moduleAt("src/lib/sources/budgetSrc.ts");
const { CEB_FILES, CEB_EXPORTS, CEB_DATA_URL, cebAggregate } = await moduleAt(
  "src/lib/sources/cebSrc.ts",
);

const json = (file) =>
  JSON.parse(fs.readFileSync(`public/data/${file}`, "utf8"));

test("srcAttrs sets kind, from and an optional note", () => {
  assert.deepEqual(srcAttrs("data", "a.json · x"), {
    "data-src-kind": "data",
    "data-src-from": "a.json · x",
  });
  assert.deepEqual(srcAttrs("quote", "A/81/6 p. 3", "verbatim"), {
    "data-src-kind": "quote",
    "data-src-from": "A/81/6 p. 3",
    "data-src-note": "verbatim",
  });
  assert.throws(() => srcAttrs("repo", "  "), /empty "from"/);
});

test("sourcesOn is true only for an explicit sources=1", () => {
  assert.equal(sourcesOn("?sources=1"), true);
  assert.equal(sourcesOn("?year=2024&sources=1"), true);
  assert.equal(sourcesOn(""), false);
  assert.equal(sourcesOn("?sources=0"), false);
  assert.equal(sourcesOn("?sources"), false);
  assert.equal(sourcesOn("?sources=true"), false);
});

test("withSources keeps the other query keys and the hash", () => {
  assert.equal(
    withSources("/system?year=2024#x", true),
    "/system?year=2024&sources=1#x",
  );
  assert.equal(withSources("/system?sources=1&view=a", false), "/system?view=a");
});

test("partsId is stable and the registry does nothing on the server", () => {
  assert.equal(partsId("series", "a", 2024, null), "series:a:2024:-");
  const attrs = partsAttrs("series:x", "x.json", () => {
    throw new Error("must not build on the server");
  });
  assert.equal(attrs["data-src-parts"], "series:x");
  assert.equal(attrs["data-src-kind"], "data");
  assert.equal(readParts("series:x"), undefined);
});

test("checkParts fails loudly on a difference or on no parts", () => {
  const part = (value) => ({ label: "p", value, from: "f" });
  assert.equal(
    checkParts({ label: "t", total: 3, unit: "USD", parts: [part(1), part(2)] })
      .ok,
    true,
  );
  assert.equal(
    checkParts({ label: "t", total: 3, unit: "USD", parts: [part(1)] }).ok,
    false,
  );
  assert.equal(checkParts({ label: "t", total: 1, unit: "USD", parts: [] }).ok, false);
  assert.equal(checkParts({ label: "t", total: 0, unit: "USD", parts: [] }).ok, true);
  assert.throws(
    () => assertParts("x", { label: "t", total: 3, unit: "USD", parts: [part(1)] }),
    /difference -2/,
  );
});

test("root parts of budget-ppb-2025.json sum to its value", () => {
  const root = json("budget-ppb-2025.json").nodes.find((node) => !node.parentId);
  const aggregate = budgetNodeAggregate(root, "expenditure");
  assert.equal(aggregate.total, root.amount);
  assert.ok(aggregate.parts.length > 50);
  const { difference } = checkParts(aggregate);
  assert.ok(Math.abs(difference) <= 0.005, `difference ${difference}`);
  // The Section 13 CHF amount is one budget-rate USD part.
  assert.ok(aggregate.parts.some((part) => /CHF/.test(part.note ?? "")));
});

test("every CEB part has a from and its file is in ceb-source.json", () => {
  const listed = new Map(
    json("ceb-source.json").files.map((file) => [file.file, file]),
  );
  for (const file of CEB_FILES) {
    assert.ok(listed.has(file), `${file} missing in ceb-source.json`);
    assert.equal(listed.get(file).url, CEB_DATA_URL + file);
  }
  for (const [name, files] of Object.entries(CEB_EXPORTS)) {
    const aggregate = cebAggregate(name, 2024, name, 3, [
      ["a", 1, "a"],
      ["b", 2, "b"],
    ]);
    assert.equal(checkParts(aggregate).ok, true);
    for (const part of aggregate.parts) {
      assert.match(part.from, /^CEB .+\.csv → .+\.json · \S/);
      assert.equal(part.url, CEB_DATA_URL + files[0]);
    }
  }
});
