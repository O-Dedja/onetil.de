/** A comparison-day counterfactual, not an identified weather-free effect. */
export type Reading = [number, number];
export type Reference = "mean" | "2015-03-18" | "2015-03-19";
export type EclipseStudy = {
  days: Record<string, number[][]>;
  analysisWindow: number[];
  fitWindows: number[][];
  sourceRevision: string;
  sourceSha256: string;
};
export type ComparisonPoint = {
  minute: number;
  observed: number;
  reference: number;
  baseline: number;
  deficit: number;
};

export function clock(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export function compareEclipse(
  study: EclipseStudy,
  reference: Reference = "mean",
  fit = true,
  placebo = false,
) {
  const target = placebo ? "2015-03-19" : "2015-03-20";
  const referenceDates = placebo ? ["2015-03-18"] : reference === "mean"
    ? ["2015-03-18", "2015-03-19"] : [reference];
  const observed = study.days[target];
  const referenceMaps = referenceDates.map(date => new Map(study.days[date].map(([minute, value]) => [minute, value])));
  const pairs = observed.map(([minute, value]) => {
    const values = referenceMaps.map(map => map.get(minute));
    if (!Number.isFinite(value) || values.some(v => v === undefined || !Number.isFinite(v))) {
      throw new Error("Comparisons require finite, clock-aligned observations");
    }
    return { minute, observed: value, reference: values.reduce<number>((sum, v) => sum + v!, 0) / values.length };
  });
  // One multiplicative least-squares coefficient, exclusively outside the
  // analysis window. No target-window measurements enter this fit.
  const fitting = pairs.filter(p => study.fitWindows.some(([start, end]) => p.minute >= start && p.minute <= end));
  const denominator = fitting.reduce((sum, p) => sum + p.reference ** 2, 0);
  const numerator = fitting.reduce((sum, p) => sum + p.reference * p.observed, 0);
  const scale = fit && denominator > 0 ? numerator / denominator : 1;
  const points: ComparisonPoint[] = pairs.map(p => ({
    ...p, baseline: p.reference * scale, deficit: p.reference * scale - p.observed,
  }));
  const [start, end] = study.analysisWindow;
  const window = points.filter(p => p.minute >= start && p.minute <= end);
  const observedEnergy = integrate(window, p => p.observed);
  const baselineEnergy = integrate(window, p => p.baseline);
  const deficitEnergy = baselineEnergy - observedEnergy;
  const maximum = window.reduce((best, p) => p.deficit > best.deficit ? p : best);
  const outsideRmse = Math.sqrt(fitting.reduce((sum, p) => sum + (p.reference * scale - p.observed) ** 2, 0) / fitting.length);
  return {
    target, referenceDates, scale, points, observedEnergy, baselineEnergy, deficitEnergy,
    percent: baselineEnergy > 0 ? 100 * deficitEnergy / baselineEnergy : null,
    maximum, outsideRmse,
  };
}

/** Trapezoids in hours: W/m² × h = Wh/m². Signed differences are retained. */
export function integrate(points: ComparisonPoint[], value: (point: ComparisonPoint) => number): number {
  return points.slice(1).reduce((sum, point, index) => {
    const previous = points[index];
    if (point.minute - previous.minute !== 10) throw new Error("Cannot integrate across a sampling gap");
    return sum + (value(previous) + value(point)) / 2 * (point.minute - previous.minute) / 60;
  }, 0);
}

export function eclipseCsv(study: EclipseStudy, result: ReturnType<typeof compareEclipse>, fit: boolean): string {
  const header = "date,source_clock,observed_W_m2,comparison_W_m2,comparison_minus_observed_W_m2,reference_dates,fit,analysis_window,scale,source_sha256,time_basis";
  const rows = result.points.map(p => [
    result.target, clock(p.minute), p.observed.toFixed(2), p.baseline.toFixed(6), p.deficit.toFixed(6),
    result.referenceDates.join("+"), fit ? "outside-window least-squares scale" : "none",
    study.analysisWindow.map(clock).join("-"), result.scale.toFixed(9), study.sourceSha256,
    "source clock; time zone and interval convention unverified",
  ].join(","));
  return [header, ...rows].join("\r\n") + "\r\n";
}
