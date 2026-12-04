import assert from "node:assert/strict";
import test from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { squarify } = await moduleAt("src/components/zoom-treemap/squarify.ts");

test("squarify: areas follow values and stay inside the box", () => {
  const values = [500, 300, 120, 50, 20, 7, 2, 1];
  const box = { x: 0, y: 0, width: 1000, height: 560 };
  const cells = squarify(
    values.map((value, index) => ({ value, data: index })),
    box,
  );
  assert.equal(cells.length, values.length);
  const total = values.reduce((a, b) => a + b, 0);
  let area = 0;
  for (const cell of cells) {
    const expected = (values[cell.data] / total) * box.width * box.height;
    assert.ok(Math.abs(cell.width * cell.height - expected) < 1e-6 * expected + 1e-6);
    assert.ok(cell.x >= -1e-9 && cell.y >= -1e-9);
    assert.ok(cell.x + cell.width <= box.width + 1e-6);
    assert.ok(cell.y + cell.height <= box.height + 1e-6);
    area += cell.width * cell.height;
  }
  assert.ok(Math.abs(area - box.width * box.height) < 1e-3);
});

test("squarify: nothing to draw gives no cells", () => {
  assert.deepEqual(squarify([], { x: 0, y: 0, width: 10, height: 10 }), []);
  assert.deepEqual(
    squarify([{ value: 0, data: 1 }], { x: 0, y: 0, width: 10, height: 10 }),
    [],
  );
});
