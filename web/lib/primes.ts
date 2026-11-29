export const PRIME_LIMIT = 1_000_000;
export const WINDOW_SIZE = 1600;

export function primeTable(limit: number) {
  const prime = new Uint8Array(limit + 1);
  prime.fill(1, 2);
  for (let p = 2; p * p <= limit; p++) {
    if (!prime[p]) continue;
    for (let multiple = p * p; multiple <= limit; multiple += p) prime[multiple] = 0;
  }
  const count = new Uint32Array(limit + 1);
  for (let n = 1; n <= limit; n++) count[n] = count[n - 1] + prime[n];
  return { prime, count };
}

export function spiralPoints(length: number): [number, number][] {
  const points: [number, number][] = [[0, 0]];
  const directions = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  let x = 0, y = 0, leg = 1, direction = 0;
  while (points.length < length) {
    for (let turn = 0; turn < 2; turn++) {
      const [dx, dy] = directions[direction % 4];
      for (let step = 0; step < leg && points.length < length; step++) {
        x += dx;
        y += dy;
        points.push([x, y]);
      }
      direction++;
    }
    leg++;
  }
  return points;
}

export function factorization(n: number) {
  const factors: number[] = [];
  for (let divisor = 2; divisor * divisor <= n; divisor++) {
    while (n % divisor === 0) { factors.push(divisor); n /= divisor; }
  }
  if (n > 1) factors.push(n);
  return factors;
}
