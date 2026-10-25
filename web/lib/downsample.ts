import type { ObservationPoint } from "./types";

/**
 * Largest Triangle Three Buckets (LTTB) downsampling algorithm.
 * Selects representative points for a visual overview. This is lossy: use
 * original observations for axes, inspection, evaluation, and data exports.
 */
export function downsampleLTTB<T extends { date: string; value: number }>(
  data: T[],
  threshold: number
): T[] {
  threshold = Math.max(0, Math.floor(threshold));
  if (data.length <= threshold) return data;
  if (threshold === 0) return [];
  if (threshold === 1) return [data[0]];
  if (threshold === 2) return [data[0], data[data.length - 1]];

  const sampled: T[] = [];
  const bucketSize = (data.length - 2) / (threshold - 2);

  // Always include the first point
  let aIndex = 0;
  sampled.push(data[aIndex]);

  for (let i = 0; i < threshold - 2; i++) {
    // Calculate average point for the next bucket (bucket c)
    const cStart = Math.floor((i + 1) * bucketSize) + 1;
    const cEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, data.length);

    let avgX = 0;
    let avgY = 0;
    const cLength = cEnd - cStart;

    for (let c = cStart; c < cEnd; c++) {
      avgX += new Date(data[c].date).getTime();
      avgY += data[c].value;
    }
    avgX /= cLength || 1;
    avgY /= cLength || 1;

    // Range for current bucket (bucket b)
    const bStart = Math.floor(i * bucketSize) + 1;
    const bEnd = Math.min(Math.floor((i + 1) * bucketSize) + 1, data.length);

    // Point a
    const aX = new Date(data[aIndex].date).getTime();
    const aY = data[aIndex].value;

    let maxArea = -1;
    let maxAreaIndex = bStart;

    for (let b = bStart; b < bEnd; b++) {
      const bX = new Date(data[b].date).getTime();
      const bY = data[b].value;

      // Triangle area: 0.5 * |aX(bY - cY) + bX(cY - aY) + cX(aY - bY)|
      const area = Math.abs(
        (aX - avgX) * (bY - aY) - (aX - bX) * (avgY - aY)
      );

      if (area > maxArea) {
        maxArea = area;
        maxAreaIndex = b;
      }
    }

    sampled.push(data[maxAreaIndex]);
    aIndex = maxAreaIndex;
  }

  // Always include the last point
  sampled.push(data[data.length - 1]);

  return sampled;
}

/**
 * Filter data within a date range and optionally downsample.
 */
export function sliceAndDownsample(
  observations: ObservationPoint[],
  startDate: Date | null,
  endDate: Date | null,
  maxPoints: number = 1200
): ObservationPoint[] {
  let filtered = observations;

  if (startDate || endDate) {
    const startMs = startDate ? startDate.getTime() : -Infinity;
    const endMs = endDate ? endDate.getTime() : Infinity;

    filtered = observations.filter((pt) => {
      const t = new Date(pt.date).getTime();
      return t >= startMs && t <= endMs;
    });
  }

  if (filtered.length > maxPoints) {
    return downsampleLTTB(filtered, maxPoints);
  }

  return filtered;
}
