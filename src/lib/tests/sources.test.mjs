import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { SRC_KINDS, srcAttrs, sourcesOn, withSources } = await moduleAt(
  "src/lib/sources/attrs.ts",
);
const {
  partsAttrs,
  partsId,
  partsVersion,
  readParts,
  hasParts,
  lazySrcAttrs,
  subscribeParts,
  checkParts,
  assertParts,
} = await moduleAt("src/lib/sources/parts.ts");
const { budgetNodeAggregate } = await moduleAt("src/lib/sources/budgetSrc.ts");
const {
  CEB_FILES,
  CEB_EXPORTS,
  CEB_DATA_URL,
  cebAggregate,
  cebPart,
  donorFiles,
} = await moduleAt("src/lib/sources/cebSrc.ts");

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
  assert.equal(
    withSources("/system?sources=1&view=a", false),
    "/system?view=a",
  );
});

test("partsId is stable; without ?sources=1 nothing registers or builds", () => {
  assert.equal(partsId("series", "a", 2024, null), "series:a:2024:-");
  const fail = () => {
    throw new Error("must not build");
  };
  // Server (no window).
  assert.deepEqual(partsAttrs("series:x", fail), {
    "data-src-kind": "data",
    "data-src-parts": "series:x",
  });
  assert.equal(hasParts("series:x"), false);
  assert.deepEqual(lazySrcAttrs("data", fail), {});
  // Browser without the flag.
  globalThis.window = { location: { search: "?year=2024" } };
  try {
    partsAttrs("series:y", fail);
    assert.equal(hasParts("series:y"), false);
    assert.deepEqual(lazySrcAttrs("data", fail), {});
  } finally {
    delete globalThis.window;
  }
});

test("with ?sources=1 parts register, notify the overlay and build on read", async () => {
  globalThis.window = { location: { search: "?sources=1" } };
  try {
    let notified = 0;
    const unsubscribe = subscribeParts(() => notified++);
    let built = 0;
    const before = partsVersion();
    partsAttrs("series:z", () => {
      built++;
      return { label: "z", total: 1, unit: "USD", parts: [] };
    });
    partsAttrs("series:z", () => {
      built++;
      return { label: "z2", total: 2, unit: "USD", parts: [] };
    });
    assert.equal(built, 0);
    assert.equal(partsVersion(), before + 2);
    await Promise.resolve();
    assert.equal(notified, 1); // batched
    assert.equal(readParts("series:z").label, "z2"); // latest builder wins
    assert.equal(built, 1);
    assert.deepEqual(
      lazySrcAttrs("quote", () => "A/1 PDF p. 2"),
      {
        "data-src-kind": "quote",
        "data-src-from": "A/1 PDF p. 2",
      },
    );
    unsubscribe();
  } finally {
    delete globalThis.window;
  }
});

test("markers pass all props and the ref through (Radix asChild triggers)", async () => {
  // moduleAt cannot link the CommonJS react package; load the component
  // with its imports taken from already loaded modules.
  const require = createRequire(import.meta.url);
  globalThis.__sourcedImports = {
    react: require("react"),
    "@/lib/sources/attrs": await moduleAt("src/lib/sources/attrs.ts"),
    "@/lib/sources/parts": await moduleAt("src/lib/sources/parts.ts"),
  };
  const source = ts
    .transpileModule(
      fs.readFileSync("src/components/sources/Sourced.tsx", "utf8"),
      {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      },
    )
    .outputText.replace(
      /import\s*\{([^}]*)\}\s*from\s*"([^"]+)";/g,
      (_match, names, specifier) =>
        `const {${names}} = globalThis.__sourcedImports[${JSON.stringify(specifier)}];`,
    );
  const { Src, SrcAggregate } = await import(
    "data:text/javascript;base64," + Buffer.from(source).toString("base64")
  );
  const ref = { current: null };
  const onPointerEnter = () => {};
  const aggregate = SrcAggregate({
    partsId: "series:p",
    build: () => ({ label: "p", total: 0, unit: "USD", parts: [] }),
    ref,
    id: "dom-id",
    tabIndex: 0,
    onPointerEnter,
    "data-state": "closed",
    children: "1",
  });
  assert.equal(aggregate.type, "span");
  assert.equal(aggregate.props.ref, ref);
  assert.equal(aggregate.props.id, "dom-id"); // the DOM id, not the parts id
  assert.equal(aggregate.props.onPointerEnter, onPointerEnter);
  assert.equal(aggregate.props.tabIndex, 0);
  assert.equal(aggregate.props["data-state"], "closed");
  assert.equal(aggregate.props["data-src-parts"], "series:p");
  assert.equal("partsId" in aggregate.props, false);
  const plain = Src({
    kind: "data",
    from: "f",
    as: "div",
    ref,
    onClick: onPointerEnter,
  });
  assert.equal(plain.type, "div");
  assert.equal(plain.props.ref, ref);
  assert.equal(plain.props.onClick, onPointerEnter);
  assert.equal(plain.props["data-src-from"], "f");
});

test("checkParts: ok or mismatch against a stated total, else derived", () => {
  const part = (value) => ({ label: "p", value, from: "f" });
  const stated = (value) => ({ value, from: "meta.total" });
  const base = { label: "t", total: 3, unit: "USD" };
  assert.equal(
    checkParts({ ...base, parts: [part(1), part(2)] }).status,
    "derived",
  );
  assert.equal(
    checkParts({ ...base, parts: [part(1), part(2)], stated: stated(3) })
      .status,
    "ok",
  );
  const bad = checkParts({ ...base, parts: [part(1)], stated: stated(3) });
  assert.equal(bad.status, "mismatch");
  assert.equal(bad.difference, -2);
  assert.equal(
    checkParts({ ...base, parts: [], stated: stated(1) }).status,
    "mismatch",
  );
  assert.throws(
    () => assertParts("x", { ...base, parts: [part(1)], stated: stated(3) }),
    /difference -2/,
  );
  assert.throws(
    () => assertParts("x", { ...base, parts: [part(3)] }),
    /no stated total/,
  );
});

test("kinds match Results and Mandates", () => {
  assert.deepEqual(Object.keys(SRC_KINDS).sort(), [
    "agent",
    "ai",
    "data",
    "quote",
    "repo",
  ]);
  assert.equal(SRC_KINDS.ai.color, "#b8135a");
  assert.equal(SRC_KINDS.agent.color, "#6b3fb5");
  assert.equal(
    SRC_KINDS.repo.meaning,
    "Text that already existed in the repository",
  );
});

test("root parts of budget-ppb-expenditure-2025.json sum to its value", () => {
  const root = json("budget-ppb-expenditure-2025.json").nodes.find(
    (node) => !node.parentId,
  );
  const aggregate = budgetNodeAggregate(root, "expenditure");
  assert.equal(aggregate.total, root.amount);
  assert.ok(aggregate.parts.length > 50);
  const check = checkParts(aggregate);
  assert.equal(check.status, "ok", `difference ${check.difference}`);
  // The Section 13 CHF amount is one budget-rate USD part.
  assert.ok(aggregate.parts.some((part) => /CHF/.test(part.note ?? "")));
  // Physical PDF pages are written "PDF p.".
  assert.match(aggregate.parts[0].from, / PDF p\. \d/);
});

test("each CEB part cites its own file, listed in ceb-source.json", () => {
  const listed = new Map(
    json("ceb-source.json").files.map((file) => [file.file, file]),
  );
  for (const file of CEB_FILES) {
    assert.ok(listed.has(file), `${file} missing in ceb-source.json`);
    assert.equal(listed.get(file).url, CEB_DATA_URL + file);
  }
  for (const [name, { files, part }] of Object.entries(CEB_EXPORTS)) {
    for (const file of files) assert.ok(listed.has(file), file);
    if (!part) {
      assert.throws(
        () => cebPart(name, 2024, "x", "a", 1),
        /name the CEB file/,
      );
      continue;
    }
    const aggregate = cebAggregate(name, 2024, name, 3, [
      ["a", 1, "a"],
      ["b", 2, "b", ["revenue_contrib_type.csv"]],
    ]);
    assert.match(
      aggregate.parts[0].from,
      new RegExp(`^CEB ${part.replace(".", "\\.")} → .+\\.json · a$`),
    );
    assert.equal(aggregate.parts[0].url, CEB_DATA_URL + part);
    assert.equal(
      aggregate.parts[1].url,
      CEB_DATA_URL + "revenue_contrib_type.csv",
    );
  }
  // Entity revenue cites the fused donor files as well as revenue.csv.
  assert.deepEqual([...CEB_EXPORTS["entity-revenue"].files].sort(), [
    "revenue.csv",
    "revenue_contrib_type.csv",
    "revenue_government_donors.csv",
    "revenue_non_gov_donors.csv",
  ]);
  assert.deepEqual(
    donorFiles({ category: "Government", record_kind: "reported_named" }),
    ["revenue_government_donors.csv"],
  );
  assert.deepEqual(donorFiles({ record_kind: "calculated_balance" }), [
    "revenue_contrib_type.csv",
    "revenue.csv",
  ]);
});
