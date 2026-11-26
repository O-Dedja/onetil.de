const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

export type Point = readonly [x: number, y: number];

const ORIGIN: Point = [0, 0];
const TRAIL_LENGTH = 1201;
const RETURN_HISTORY = 160;

export type Walk = {
  position: Point;
  steps: number;
  returns: number;
  returnSteps: number[];
  trail: Point[];
  extent: number;
};

export const INITIAL_WALK: Walk = {
  position: ORIGIN,
  steps: 0,
  returns: 0,
  returnSteps: [],
  trail: [ORIGIN],
  extent: 0,
};

export function takeStep(walk: Walk, draw: number): Walk {
  const [dx, dy] = DIRECTIONS[Math.floor(draw * DIRECTIONS.length)];
  const [x, y] = walk.position;
  const position: Point = [x + dx, y + dy];
  const steps = walk.steps + 1;
  const returned = position[0] === 0 && position[1] === 0;

  return {
    position,
    steps,
    returns: walk.returns + Number(returned),
    returnSteps: returned ? [...walk.returnSteps.slice(1 - RETURN_HISTORY), steps] : walk.returnSteps,
    trail: [...walk.trail.slice(1 - TRAIL_LENGTH), position],
    extent: Math.max(walk.extent, Math.abs(position[0]), Math.abs(position[1])),
  };
}
