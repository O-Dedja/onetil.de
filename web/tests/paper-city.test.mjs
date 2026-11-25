import assert from "node:assert/strict";
import { test } from "node:test";
import { INITIAL_WALK, takeStep } from "../lib/paper-city.ts";

test("four equal ranges map to the four cardinal moves", () => {
  const cases = [
    [0, [0, 1]],
    [0.25, [1, 0]],
    [0.5, [0, -1]],
    [0.75, [-1, 0]],
  ];
  for (const [draw, point] of cases) {
    const walk = takeStep(INITIAL_WALK, draw);
    assert.deepEqual(walk.position, point);
    assert.equal(walk.steps, 1);
    assert.equal(walk.returns, 0);
  }
});

test("the starting square counts only when revisited", () => {
  const walk = [0.25, 0.75, 0, 0.25, 0.5, 0.75, 0].reduce(takeStep, INITIAL_WALK);
  assert.deepEqual(walk.position, [0, 1]);
  assert.deepEqual(walk.returnSteps, [2, 6]);
  assert.equal(walk.steps, 7);
  assert.equal(walk.returns, 2);
  assert.equal(walk.steps - walk.returnSteps.at(-1), 1);
  assert.deepEqual(INITIAL_WALK.returnSteps, []);
  assert.equal(INITIAL_WALK.returns, 0);
});

test("the walker continues beyond the initial map and the trail stays bounded", () => {
  let walk = INITIAL_WALK;
  for (let step = 0; step < 1600; step++) walk = takeStep(walk, 0.25);
  assert.deepEqual(walk.position, [1600, 0]);
  assert.equal(walk.extent, 1600);
  assert.equal(walk.steps, 1600);
  assert.equal(walk.returns, 0);
  assert.deepEqual(walk.trail[0], [400, 0]);
});

test("older timeline marks age out while cumulative returns remain exact", () => {
  let walk = INITIAL_WALK;
  for (let count = 0; count < 180; count++) {
    walk = takeStep(takeStep(walk, 0), 0.5);
  }
  assert.equal(walk.returns, 180);
  assert.deepEqual(walk.position, [0, 0]);
  assert.equal(walk.returnSteps.length, 160);
  assert.equal(walk.returnSteps.at(-1), 360);
});
