import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { childLayout, exceedingParents } = await moduleAt(
  "src/lib/budgetResidual.ts",
);

test("residual above rounding gets a tile; children keep their size", () => {
  assert.deepEqual(childLayout(100_000, [40_000, 30_000]), {
    residual: 30_000,
    drawResidual: true,
    exceeds: false,
    scale: 1,
  });
  const rounding = childLayout(100_000, [99_999]);
  assert.equal(rounding.drawResidual, false);
  assert.equal(rounding.exceeds, false);
  const over = childLayout(100_000, [80_000, 70_000]);
  assert.equal(over.exceeds, true);
  assert.equal(over.scale, 100_000 / 150_000);
  assert.equal(childLayout(50, []).drawResidual, true);
  assert.throws(() => childLayout(1, [Number.NaN]));
});

const ppbFiles = fs
  .readdirSync("public/data")
  .filter((name) => /^budget-ppb-.*\d{4}\.json$/.test(name));

test("programme budget: tile areas add up to each part and section", () => {
  let views = 0;
  for (const name of ppbFiles) {
    const { nodes } = JSON.parse(
      fs.readFileSync(`public/data/${name}`, "utf8"),
    );
    const children = (parent, tier) =>
      nodes.filter(
        (node) =>
          node.parentId === parent.id && node.tier === tier && node.amount > 0,
      );
    let residualTiles = 0;
    for (const part of nodes.filter(
      (node) => node.tier === "part" && node.amount > 0,
    )) {
      const sections = children(part, "section");
      const partLayout = childLayout(
        part.amount,
        sections.map((section) => section.amount),
      );
      let area = partLayout.drawResidual ? partLayout.residual : 0;
      for (const section of sections) {
        const units = children(section, "budget_unit");
        const layout = childLayout(
          section.amount,
          units.map((unit) => unit.amount),
        );
        if (layout.drawResidual && units.length) residualTiles += 1;
        const sectionArea =
          units.reduce((sum, unit) => sum + unit.amount * layout.scale, 0) +
          (layout.drawResidual ? layout.residual : 0);
        assert.ok(Math.abs(sectionArea - section.amount) < 1, name);
        area += sectionArea * partLayout.scale;
      }
      assert.ok(Math.abs(area - part.amount) < 1, `${name} part ${part.code}`);
    }
    if (residualTiles) views += 1;
  }
  assert.ok(views > 0);
});

test("approved 2019: sections whose items exceed the published total are listed", () => {
  const { nodes } = JSON.parse(
    fs.readFileSync("public/data/budget-ppb-approved-2019.json", "utf8"),
  );
  const listed = exceedingParents(nodes);
  const section3 = listed.find((item) => item.label.startsWith("Section 3:"));
  assert.ok(section3);
  assert.ok(Math.abs(section3.excess / 1e6 - 98.01) < 0.01);
});
