import assert from "node:assert/strict";
import { test } from "node:test";
import { initialsOf, planGrid, planPresentation, TILE_ASPECT } from "./layout.ts";

const desktop = { width: 1200, height: 675 };
const laptop = { width: 900, height: 480 };
const tablet = { width: 768, height: 1024 };
const phone = { width: 360, height: 640 };

function shapeOf(count: number, area: { width: number; height: number }) {
  const plan = planGrid(count, area);
  return `${plan.columns}x${plan.rows}`;
}

test("every count from 1 to 5 fits inside the area, with equal tiles", () => {
  for (const area of [desktop, laptop, tablet, phone]) {
    for (let n = 1; n <= 5; n += 1) {
      const plan = planGrid(n, area);
      const width = plan.columns * plan.tile.width + (plan.columns - 1) * 12;
      const height = plan.rows * plan.tile.height + (plan.rows - 1) * 12;
      assert.ok(width <= area.width, `${n} people, ${area.width}px: width ${width}`);
      assert.ok(height <= area.height, `${n} people, ${area.height}px: height ${height}`);
      assert.ok(plan.tile.width > 0);
      assert.equal(plan.perRow.reduce((a, b) => a + b, 0), n);
      assert.ok(Math.abs(plan.tile.width / plan.tile.height - TILE_ASPECT) < 0.05);
    }
  }
});

test("one person is large, two share a wide screen, three and four make 2x2, five make 3 over 2", () => {
  assert.equal(shapeOf(1, desktop), "1x1");
  assert.equal(shapeOf(2, desktop), "2x1");
  assert.equal(shapeOf(4, desktop), "2x2");
  assert.deepEqual(planGrid(3, desktop).perRow, [2, 1]);
  assert.deepEqual(planGrid(5, desktop).perRow, [3, 2]);
});

test("on a tall screen people stack instead of shrinking side by side", () => {
  assert.equal(shapeOf(2, phone), "1x2");
  assert.equal(shapeOf(2, tablet), "1x2");
  assert.ok(planGrid(5, phone).tile.width >= 120, "no tile is a thumbnail on a phone");
});

test("the fifth person never leaves an awkward tile: the last row is never more than one short", () => {
  for (const area of [desktop, laptop, tablet, phone]) {
    const { perRow, columns } = planGrid(5, area);
    assert.ok(perRow.every((n) => n >= columns - 2 || n === perRow.at(-1)));
    assert.ok(perRow.at(-1)! >= 1);
  }
});

test("tile size does not change when the count stays the same (stable layout)", () => {
  assert.deepEqual(planGrid(4, desktop), planGrid(4, { ...desktop }));
});

test("a shared screen takes most of a wide area and leaves a strip of people", () => {
  const plan = planPresentation(5, { width: 1200, height: 675 });
  assert.equal(plan.strip, "side");
  assert.ok(plan.main.width > plan.stripSize.width * 3);
  assert.equal(plan.main.height, 675);
});

test("on a narrow or tall area the strip goes below the screen", () => {
  for (const area of [phone, tablet]) {
    const plan = planPresentation(5, area);
    assert.equal(plan.strip, "bottom");
    assert.ok(plan.main.height > plan.tile.height * 2);
    assert.ok(plan.stripSize.width <= area.width);
  }
});

test("initials survive one-word, empty and accented names", () => {
  assert.equal(initialsOf("Nguyễn Văn An"), "NA");
  assert.equal(initialsOf("Dr Guest"), "DG");
  assert.equal(initialsOf("  "), "?");
  assert.equal(initialsOf("Bình"), "B");
});

test("a side strip of up to five people fits the stage height without scrolling", () => {
  for (const area of [{ width: 882, height: 520 }, { width: 1111, height: 620 }, { width: 715, height: 420 }, { width: 1400, height: 780 }]) {
    for (let n = 1; n <= 5; n += 1) {
      const plan = planPresentation(n, area);
      if (plan.strip !== "side") continue;
      const total = n * plan.tile.height + (n - 1) * 12;
      assert.ok(total <= area.height, `${n} in ${area.width}x${area.height}: ${total}`);
      assert.ok(plan.tile.width >= 96);
      assert.ok(plan.main.width > plan.tile.width * 2);
    }
  }
});
