// Brownian exit locations in the unit disk. Screen coordinates increase downward.
export type Point = { x: number; y: number };
export const CENTER: Point = { x: 0, y: 0 };
export const DIRECTIONS = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];
export const INITIAL_FRAME = [true, true, true, false, false, false, false, true];
const TURN = Math.PI * 2;

export function radial(angle: number, radius = 1): Point {
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

export const EDGES = DIRECTIONS.map((_, i) => radial((i - 2.5) * TURN / 8));

function angleOf(p: Point) {
  return (Math.atan2(p.y, p.x) / TURN + 1) % 1;
}

// The disk automorphism (z + p) / (1 + conjugate(p) z) carries 0 to p.
// It carries a uniform exit from the center to a Brownian exit from p.
export function moveTo(z: Point, p: Point): Point {
  const a = z.x + p.x, b = z.y + p.y;
  const c = 1 + p.x * z.x + p.y * z.y, d = p.x * z.y - p.y * z.x;
  const norm = c * c + d * d;
  return { x: (a * c + b * d) / norm, y: (b * c - a * d) / norm };
}

export function sampleWalk(random = Math.random): Point[] {
  const path = [CENTER];
  let here = CENTER;
  // Each jump samples the first exit from a disk centered on the current point.
  // By rotational symmetry that exit is uniform. Leave room for a final exact exit.
  while (path.length <= 1200) {
    const gap = 1 - Math.hypot(here.x, here.y);
    if (gap <= .035) break;
    const delta = radial(TURN * random(), Math.min(.095, .8 * gap));
    here = { x: here.x + delta.x, y: here.y + delta.y };
    path.push(here);
  }
  return [...path, moveTo(radial(TURN * random()), here)];
}

export function exitAngle(path: Point[]) {
  return angleOf(path[path.length - 1]);
}

export function initialBatch() {
  // A reproducible opening experiment keeps the server and browser in agreement.
  let seed = 2015;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const path = sampleWalk(random);
  const angles = [exitAngle(path), ...Array.from({length: 63}, random)].sort((a, b) => a - b);
  return { path, angles };
}

export function frameArc(point: Point) {
  return Math.floor((angleOf(point) * 8 + 2.5) % 8);
}

export function edgeAngles(probe: Point) {
  const inverse = { x: -probe.x, y: -probe.y };
  return EDGES.map(edge => angleOf(moveTo(edge, inverse)));
}

function lowerBound(sorted: number[], value: number) {
  let left = 0, right = sorted.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (sorted[mid] < value) left = mid + 1;
    else right = mid;
  }
  return left;
}

// Adjacent warm sections form one arc. A full turn has no endpoints.
export function warmArcs(frame: boolean[]) {
  const arcs = [];
  for (let i = 0; i < frame.length; i++) {
    if (!frame[i] || frame[(i + frame.length - 1) % frame.length]) continue;
    let end = (i + 1) % frame.length;
    while (frame[end]) end = (end + 1) % frame.length;
    arcs.push({ start: i, end });
  }
  return { arcs, full: frame.every(Boolean) };
}

export function warmExitTotal(edges: number[], warm: ReturnType<typeof warmArcs>, angles?: number[]) {
  // Arc length in turns gives exact harmonic measure. With a sample, count
  // the angles in the same arcs. Determine wrapping before ranking because
  // two different edges can have the same sample rank.
  const turn = angles?.length ?? 1;
  if (warm.full) return turn;
  let total = 0;
  for (const { start, end } of warm.arcs) {
    const a = edges[start], b = edges[end];
    total += angles ? lowerBound(angles, b) - lowerBound(angles, a) : b - a;
    if (b < a) total += turn;
  }
  return total;
}
