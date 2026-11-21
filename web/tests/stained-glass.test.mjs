import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CENTER, INITIAL_FRAME, edgeAngles, frameArc, initialBatch, moveTo, radial, sampleWalk, warmArcs, warmExitTotal } from '../lib/stained-glass.ts';

test('center symmetry, uniform frames, and an off-center Poisson solution', () => {
  for (let k = 0; k <= 8; k++) {
    const frame = INITIAL_FRAME.map((_, i) => i < k);
    assert.ok(Math.abs(warmExitTotal(edgeAngles(CENTER), warmArcs(frame)) - k / 8) < 1e-12);
  }
  // Warm right semicircle around its symmetry axis. Harmonic measure is
  // 1/2 + (2/pi) atan(r) in a coordinate system aligned to that axis.
  const point = radial(-Math.PI / 8, .73);
  const right = [false, true, true, true, true, false, false, false];
  const aligned = radial(Math.PI / 8, .73);
  assert.ok(Math.abs(warmExitTotal(edgeAngles(aligned), warmArcs(right)) - (.5 + 2 / Math.PI * Math.atan(.73))) < 1e-12);
  for (const frame of [Array(8).fill(true), Array(8).fill(false)]) {
    assert.equal(warmExitTotal(edgeAngles(point), warmArcs(frame), [.99]), Number(frame[0]));
  }
});

test('estimated warm exits agree with tracing each transformed endpoint', () => {
  const { angles } = initialBatch();
  for (const probe of [CENTER, { x: -.92, y: .2 }, { x: .22, y: -.61 }]) {
    for (let mask = 0; mask < 256; mask++) {
      const frame = Array.from({ length: 8 }, (_, i) => !!(mask & (1 << i)));
      const direct = angles.filter(u => frame[frameArc(moveTo(radial(2 * Math.PI * u), probe))]).length;
      assert.equal(warmExitTotal(edgeAngles(probe), warmArcs(frame), angles), direct);
    }
  }
});

test('a traced walk samples small interior steps and ends exactly at the frame', () => {
  const {path} = initialBatch();
  const probe = { x: .41, y: .22 };
  const steps = path.length - 1;
  assert.ok(steps > 10 && steps <= 1201);
  for (let i = 1; i < steps; i++) {
    const here = path[i - 1], there = path[i];
    const distance = Math.hypot(there.x - here.x, there.y - here.y);
    assert.ok(Math.abs(distance - Math.min(.095, .8 * (1 - Math.hypot(here.x, here.y)))) < 1e-12);
    assert.ok(Math.hypot(there.x, there.y) < 1);
  }
  assert.deepEqual(moveTo(path[0], probe), probe);
  const end = moveTo(path.at(-1), probe);
  assert.ok(Math.abs(Math.hypot(end.x, end.y) - 1) < 1e-12);
  assert.deepEqual(initialBatch(), initialBatch());
});

test('the traced step count varies, including in the bounded worst case', () => {
  const straight = sampleWalk(() => 0);
  let angle = 0;
  const alternating = sampleWalk(() => { angle = .5 - angle; return angle; });
  assert.equal(straight.length - 1, 12);
  assert.equal(alternating.length - 1, 1201);
  assert.ok(Math.abs(Math.hypot(alternating.at(-1).x, alternating.at(-1).y) - 1) < 1e-12);
});
