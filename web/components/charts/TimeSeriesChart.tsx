"use client";

import { isConceptId } from "@/lib/concepts";
import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { scaleLinear, scaleUtc } from "d3-scale";
import { line, area } from "d3-shape";
import type { EvaluationMetric, ForecastMeta, ForecastPoint, ObservationPoint } from "@/lib/types";
import { downsampleLTTB } from "@/lib/downsample";
import { AccessibleDataSummary } from "./AccessibleDataSummary";
import styles from "./TimeSeriesChart.module.css";

interface TimeSeriesChartProps {
  datasetId?: string;
  initialForecast?: ExperimentResult;
  observations: ObservationPoint[];
  forecast?: ForecastPoint[];
  forecastMeta?: ForecastMeta | null;
  unit: string;
  seriesLabel: string;
  frequency: string;
  caption?: string;
  compact?: boolean;
}

type Range = "1M" | "6M" | "1Y" | "5Y" | "All" | "Forecast";
type InspectPoint = { date: string; value: number; kind: "Observed" | "Forecast"; lower?: number; upper?: number };
interface ExperimentResult {
  model: string; origin: string; forecast: ForecastPoint[];
  modelVersion?: string; methodology?: string;
  evaluation: EvaluationMetric[];
  training: { start: string; end: string; count: number; filledCount?: number; contextLimit?: number };
  quantileLevels: number[];
  comparison: { count: number; start?: string; end?: string };
}
const MODELS = [
  ["chronos-2", "Chronos-2 · Amazon pretrained"],
  ["autoets", "Auto ETS (experimental)"], ["autoarima", "Auto ARIMA (experimental)"],
  ["seasonal-naive", "Seasonal naive"], ["naive-drift", "Naive with drift"],
];
const EMPTY_FORECAST: ForecastPoint[] = [];
const DAY = 86_400_000;
const formatNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const formatDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

/** Date lookup stays at full resolution even when the drawn line is downsampled. */
function nearestIndex(points: { date: string }[], timestamp: number) {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (Date.parse(points[mid].date) < timestamp) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return 0;
  if (lo === points.length) return points.length - 1;
  return timestamp - Date.parse(points[lo - 1].date) <= Date.parse(points[lo].date) - timestamp ? lo - 1 : lo;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TimeSeriesChart(props: TimeSeriesChartProps) {
  return props.observations.length === 0
    ? <p className={styles.empty}>No observations yet for {props.seriesLabel}.</p>
    : <PopulatedChart {...props} />;
}

function PopulatedChart({ datasetId, initialForecast, observations, forecast: publishedForecast = EMPTY_FORECAST, forecastMeta, unit, seriesLabel, frequency, caption, compact = false }: TimeSeriesChartProps) {
  const lastIndex = observations.length - 1;
  const minOriginIndex = Math.min(2, lastIndex);
  const defaultModel = forecastMeta?.model ?? "chronos-2";
  const defaultHorizon = Math.min(120, forecastMeta?.forecastHorizon ?? (frequency === "daily" ? 30 : 12));
  const [selection, setSelection] = useState({
    model: initialForecast?.model ?? defaultModel,
    originIndex: initialForecast ? observations.findIndex(point => point.date === initialForecast.origin) : lastIndex,
    horizon: initialForecast?.forecast.length ?? defaultHorizon,
  });
  const [result, setResult] = useState<ExperimentResult | null>(initialForecast ?? null);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const requestVersion = useRef(0);
  const originDragging = useRef(false);
  const isPublished = selection.model === defaultModel && selection.originIndex === lastIndex && selection.horizon === defaultHorizon && !result;
  const forecast = result?.forecast ?? (isPublished ? publishedForecast : EMPTY_FORECAST);
  const activeModel = result?.model ?? (isPublished ? forecastMeta?.model : undefined);
  const [catalog, setCatalog] = useState<{ models: { model: string; origins: string[]; pending: boolean }[] } | null>(null);
  useEffect(() => {
    if (compact || !datasetId) return;
    const pending = new AbortController();
    fetch(`/api/forecast?id=${encodeURIComponent(datasetId)}&catalog=1`, { signal: pending.signal })
      .then(response => response.ok ? response.json() : null).then(value => { if (!pending.signal.aborted) setCatalog(value); })
      .catch(() => {});
    return () => pending.abort();
  }, [compact, datasetId]);
  const cachedModel = !["naive-drift", "seasonal-naive"].includes(selection.model);
  const availableOrigins = catalog?.models.find(item => item.model === selection.model)?.origins ?? [];
  const changeSelection = (next: Partial<typeof selection>) => {
    controller.current?.abort();
    requestVersion.current += 1;
    setLoading(false);
    setForecastError(null);
    setResult(null);
    setSelection(current => {
      const changed = { ...current, ...next };
      if (!["naive-drift", "seasonal-naive"].includes(changed.model)) {
        const dates = catalog?.models.find(item => item.model === changed.model)?.origins ?? [];
        if (dates.length) {
          const chosen = dates[nearestIndex(dates.map(date => ({ date })), Date.parse(observations[changed.originIndex].date))];
          changed.originIndex = observations.findIndex(point => point.date === chosen);
        }
      }
      return changed;
    });
  };
  const runForecast = async () => {
    if (!datasetId || selection.horizon < 1 || selection.horizon > 120) return;
    if (cachedModel && !availableOrigins.length) {
      setForecastError("Saved forecasts for this model are awaiting the first successful GitHub computation. Please try a lightweight model meanwhile.");
      return;
    }
    controller.current?.abort();
    const pending = new AbortController();
    controller.current = pending;
    const version = ++requestVersion.current;
    setLoading(true);
    setForecastError(null);
    try {
      const response = await fetch("/api/forecast", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: pending.signal,
        body: JSON.stringify({ id: datasetId, model: selection.model, origin: observations[selection.originIndex].date, horizon: selection.horizon }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to run this forecast.");
      const expectedOrigin = observations[selection.originIndex].date;
      if (body.model !== selection.model || body.origin !== expectedOrigin || !Array.isArray(body.forecast) || body.forecast.length !== selection.horizon ||
          body.forecast.some((point: ForecastPoint, index: number) => ![point.lower, point.median, point.upper].every(Number.isFinite) ||
            !(point.lower <= point.median && point.median <= point.upper) || !Number.isFinite(Date.parse(point.date)) || point.date <= (index ? body.forecast[index - 1].date : expectedOrigin))) {
        throw new Error("The forecast service returned an invalid result.");
      }
      if (requestVersion.current === version) setResult(body as ExperimentResult);
    } catch (error) {
      if (requestVersion.current === version && !pending.signal.aborted) setForecastError(error instanceof Error ? error.message : "Unable to run this forecast.");
    } finally {
      if (requestVersion.current === version) setLoading(false);
    }
  };
  useEffect(() => () => { requestVersion.current += 1; controller.current?.abort(); }, []);
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(960);
  const [range, setRange] = useState<Range>(initialForecast?.forecast.length || publishedForecast.length ? "Forecast" : "All");
  const [customRange, setCustomRange] = useState<[number, number] | null>(null);
  const [showBand, setShowBand] = useState(true);
  const [hoverDate, setHoverDate] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  const height = compact ? 160 : width < 540 ? 300 : 380;
  const margin = compact ? { top: 12, right: 8, bottom: 14, left: 8 } : { top: 24, right: 16, bottom: 42, left: width < 540 ? 57 : 72 };
  const firstTime = Date.parse(observations[0].date);
  const origin = observations[compact ? lastIndex : selection.originIndex];
  const latestTime = Date.parse(observations[lastIndex].date);
  const originTime = Date.parse(origin.date);
  const endTime = Math.max(latestTime, publishedForecast.length ? Date.parse(publishedForecast[publishedForecast.length - 1].date) : latestTime, forecast.length ? Date.parse(forecast[forecast.length - 1].date) : latestTime);
  const levels = result?.quantileLevels ?? forecastMeta?.quantileLevels;
  const interval = levels?.length
    ? Math.round((Math.max(...levels) - Math.min(...levels)) * 100)
    : null;
  const bandLabel = interval ? `${interval}% prediction interval` : "Prediction interval";

  const [start, end] = useMemo(() => {
    if (customRange && !compact) return customRange;
    let start = firstTime;
    const selectedRange = compact ? (forecast.length ? "Forecast" : "All") : range;
    const anchor = new Date(latestTime);
    if (selectedRange === "Forecast") {
      const forecastSpan = (forecast.length ? Date.parse(forecast[forecast.length - 1].date) : endTime) - originTime;
      // A projection remains legible beside a few forecast horizons of context.
      start = originTime - Math.max(forecastSpan * 3, frequency === "daily" ? 90 * DAY : 365 * DAY);
    } else if (selectedRange !== "All") {
      if (selectedRange === "1M") anchor.setUTCMonth(anchor.getUTCMonth() - 1);
      if (selectedRange === "6M") anchor.setUTCMonth(anchor.getUTCMonth() - 6);
      if (selectedRange === "1Y") anchor.setUTCFullYear(anchor.getUTCFullYear() - 1);
      if (selectedRange === "5Y") anchor.setUTCFullYear(anchor.getUTCFullYear() - 5);
      start = anchor.getTime();
    }
    return [Math.max(firstTime, start), Math.max(endTime, firstTime + DAY)];
  }, [compact, customRange, endTime, firstTime, forecast, frequency, latestTime, originTime, range]);

  const visibleObservations = useMemo(() => observations.filter(point => {
    const date = Date.parse(point.date);
    return date >= start && date <= end;
  }), [observations, start, end]);
  const visibleForecast = useMemo(() => forecast.filter(point => {
    const date = Date.parse(point.date);
    return date >= start && date <= end;
  }), [forecast, start, end]);
  const sampled = useMemo(() => downsampleLTTB(visibleObservations, compact ? 180 : Math.ceil(width * 2)), [compact, visibleObservations, width]);
  const extent = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const point of visibleObservations) { min = Math.min(min, point.value); max = Math.max(max, point.value); }
    for (const point of visibleForecast) { min = Math.min(min, showBand ? point.lower : point.median); max = Math.max(max, showBand ? point.upper : point.median); }
    if (!Number.isFinite(min)) return [0, 1];
    const pad = (max - min) * 0.1 || Math.max(Math.abs(min) * 0.05, 1);
    return [min - pad, max + pad];
  }, [visibleObservations, visibleForecast, showBand]);
  const x = scaleUtc().domain([new Date(start), new Date(end)]).range([margin.left, width - margin.right]);
  const y = scaleLinear().domain(extent).nice(5).range([height - margin.bottom, margin.top]);
  const observedPath = line<ObservationPoint>().x(point => x(new Date(point.date))).y(point => y(point.value))(sampled);
  const afterOrigin = sampled.filter(point => Date.parse(point.date) >= originTime);
  const actualPath = line<ObservationPoint>().x(point => x(new Date(point.date))).y(point => y(point.value))(afterOrigin);
  // The bridge is a visual connection only; it is never exported as a forecast.
  const projected = visibleForecast.length && originTime >= start && originTime <= end && originTime < Date.parse(visibleForecast[0].date)
    ? [{ date: origin.date, median: origin.value, lower: origin.value, upper: origin.value }, ...visibleForecast]
    : visibleForecast;
  const forecastPath = line<ForecastPoint>().x(point => x(new Date(point.date))).y(point => y(point.median))(projected);
  const bandPath = area<ForecastPoint>().x(point => x(new Date(point.date))).y0(point => y(point.lower)).y1(point => y(point.upper))(projected);
  const originX = x(new Date(originTime));
  const xTicks = x.ticks(width < 540 ? 3 : 6);
  const tickFormat = new Intl.DateTimeFormat("en", end - start > 3 * 365 * DAY
    ? { year: "numeric", timeZone: "UTC" }
    : end - start > 90 * DAY ? { month: "short", year: "2-digit", timeZone: "UTC" }
    : { day: "numeric", month: "short", timeZone: "UTC" });
  // A historical forecast and the observed outcome share a date. One keyboard
  // stop per date prevents ArrowRight from becoming stuck on duplicate dates;
  // the readout below presents both values for that stop.
  const inspectionPoints = useMemo<InspectPoint[]>(() => {
    const points = new Map<string, InspectPoint>();
    for (const point of visibleObservations) points.set(point.date, { ...point, kind: "Observed" });
    for (const point of visibleForecast) {
      if (!points.has(point.date)) points.set(point.date, { date: point.date, value: point.median, lower: point.lower, upper: point.upper, kind: "Forecast" });
    }
    return [...points.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [visibleObservations, visibleForecast]);
  const hovered = hoverDate === null || !inspectionPoints.length ? null : inspectionPoints[nearestIndex(inspectionPoints, hoverDate)];
  const hoverX = hovered ? x(new Date(hovered.date)) : 0;
  const actualAtHover = hovered ? visibleObservations.find(point => point.date === hovered.date) : undefined;
  const forecastAtHover = hovered ? visibleForecast.find(point => point.date === hovered.date) : undefined;
  const moveOriginAt = (timestamp: number) => {
    const originIndex = Math.max(minOriginIndex, Math.min(lastIndex, nearestIndex(observations, timestamp)));
    changeSelection({ originIndex });
    setHoverDate(null);
  };

  const pointerX = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return Math.max(margin.left, Math.min(width - margin.right, (event.clientX - bounds.left) * width / bounds.width));
  };
  const inspectKeyboard = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "Escape") { setHoverDate(null); setCustomRange(null); return; }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !inspectionPoints.length) return;
    event.preventDefault();
    let index = hoverDate === null ? inspectionPoints.length - 1 : nearestIndex(inspectionPoints, hoverDate);
    if (event.key === "Home") index = 0;
    else if (event.key === "End") index = inspectionPoints.length - 1;
    else index += event.key === "ArrowRight" ? 1 : -1;
    setHoverDate(Date.parse(inspectionPoints[Math.max(0, Math.min(inspectionPoints.length - 1, index))].date));
  };
  const filename = seriesLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const downloadCSV = useCallback(() => {
    const quote = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const rows: (string | number)[][] = [["Date", "Type", "Value", "Lower", "Upper", "Unit"]];
    observations.forEach(point => rows.push([point.date, "Observed", point.value, "", "", unit]));
    forecast.forEach(point => rows.push([point.date, "Forecast", point.median, point.lower, point.upper, unit]));
    saveBlob(new Blob([rows.map(row => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }), `${filename}.csv`);
  }, [observations, forecast, unit, filename]);
  const downloadPNG = () => {
    if (!svg.current) return;
    setExportError(null);
    const copy = svg.current.cloneNode(true) as SVGSVGElement;
    // CSS modules and custom properties cannot travel with a standalone SVG.
    const sourceNodes = [svg.current, ...svg.current.querySelectorAll("*")];
    const targetNodes = [copy, ...copy.querySelectorAll("*")];
    sourceNodes.forEach((node, index) => {
      const computed = getComputedStyle(node);
      const target = targetNodes[index] as SVGElement;
      for (const property of ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "opacity"]) target.style.setProperty(property, computed.getPropertyValue(property));
    });
    copy.querySelectorAll('[data-inspection="true"]').forEach(node => node.remove());
    copy.setAttribute("width", String(width));
    copy.setAttribute("height", String(height));
    const imageUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = width * 2;
        canvas.height = (height + 100) * 2;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image export is unavailable in this browser.");
        context.scale(2, 2);
        context.fillStyle = getComputedStyle(container.current!).getPropertyValue("--paper").trim();
        context.fillRect(0, 0, width, height + 100);
        context.fillStyle = getComputedStyle(container.current!).getPropertyValue("--ink").trim();
        context.font = "14px sans-serif";
        context.fillText(`${seriesLabel} · ${unit}`, 16, 26, width - 32);
        context.font = "11px sans-serif";
        context.fillText(forecast.length ? `Model: ${activeModel ?? selection.model} · Origin: ${origin.date} · ${bandLabel} (nominal)` : "Solid: observed", 16, 46, width - 32);
        context.fillText(forecast.length ? "Solid: observed · Dashed: forecast · Shading: prediction interval" : "Solid: observed", 16, 65, width - 32);
        context.drawImage(image, 0, 85, width, height);
        canvas.toBlob(blob => { if (blob) saveBlob(blob, `${filename}.png`); }, "image/png");
      } catch { setExportError("Unable to export this chart. You can still download the data as CSV."); }
      finally { URL.revokeObjectURL(imageUrl); }
    };
    image.onerror = () => { URL.revokeObjectURL(imageUrl); setExportError("Unable to export this chart. You can still download the data as CSV."); };
    image.src = imageUrl;
  };

  return (
    <div className={styles.chartWrapper} ref={container}>
      {!compact && <>
        <div className={styles.chartHeading}>
          <span className={styles.unit}>{unit}</span>
          <span className={styles.model}>
            {activeModel && (result || (isPublished && forecast.length > 0))
              ? <>{isConceptId(activeModel) ? <ConceptTerm id={activeModel}/> : activeModel}{result ? " · selected origin" : " · published"}</>
              : "Choose an origin and run a forecast"}
          </span>
        </div>
        {datasetId && <section className={styles.experiment} aria-label="Forecast experiment">
          <div className={styles.experimentFields}>
            <label>Forecast model<select aria-label="Forecast model" value={selection.model} onChange={event => changeSelection({ model: event.target.value })}>
              {MODELS.map(([value, label]) => <option key={value} value={value} disabled={value === "seasonal-naive" && !["monthly", "quarterly", "weekly"].includes(frequency)}>{label}{value === "seasonal-naive" && !["monthly", "quarterly", "weekly"].includes(frequency) ? " · no fixed season specified" : ""}</option>)}
            </select></label>
            <label>Forecast origin<input aria-label="Forecast origin date" type="date" min={observations[minOriginIndex].date} max={observations[lastIndex].date} value={origin.date} onChange={event => {
              if (!Number.isFinite(Date.parse(event.target.value))) return;
              moveOriginAt(Date.parse(event.target.value));
            }} /></label>
            <label>Horizon · {frequency} steps<input aria-label="Forecast horizon" type="number" min={1} max={120} value={selection.horizon} onChange={event => changeSelection({ horizon: Math.max(1, Math.min(120, Number(event.target.value) || 1)) })} /></label>
            <button type="button" className={styles.runButton} disabled={loading || observations.length < 3} onClick={runForecast}>{loading ? "Forecasting…" : "Run forecast"}</button>
          </div>
          {cachedModel && <p className={styles.hint}>{availableOrigins.length ? `Computed on GitHub. The origin snaps to ${availableOrigins.length} saved dates; later observations remain available for comparison.` : "Saved forecasts are preparing on GitHub. Lightweight models can still run at any date."}</p>}
          <label className={styles.originSliderLabel}>Move the forecast origin <span>{formatDate.format(new Date(origin.date))}</span>
            <input aria-label="Forecast origin" type="range" min={minOriginIndex} max={lastIndex} value={selection.originIndex} aria-valuetext={formatDate.format(new Date(origin.date))} onChange={event => changeSelection({ originIndex: Number(event.target.value) })} />
          </label>
          <div className={styles.experimentNote}>
            <p>Drag the vertical <ConceptTerm id="forecast-origin">origin</ConceptTerm> line or choose a date, then run a model. Only readings at or before that date enter the forecast; later observations stay visible for comparison.</p>
            <button type="button" className={styles.resetPublished} onClick={() => changeSelection({ model: defaultModel, originIndex: lastIndex, horizon: defaultHorizon })}>Reset to published view</button>
          </div>
          {forecastError && <p className={styles.forecastError} role="alert">{forecastError}</p>}
          {loading && <p className={styles.requestStatus} role="status">Running {MODELS.find(([value]) => value === selection.model)?.[1] ?? selection.model} on observations through {origin.date}. You can change the origin to cancel this request.</p>}
          {!loading && !result && !isPublished && !forecastError && <p className={styles.requestStatus} role="status">Selection changed. Run the forecast to compare this model with the observations.</p>}
          {result && <div className={styles.comparison} aria-label="Selected-origin forecast evaluation">
            <p><strong>{result.model}</strong>{result.modelVersion ? ` (${result.modelVersion})` : ""} fitted through <time dateTime={result.origin}>{formatDate.format(new Date(result.origin))}</time>, using {result.training?.count?.toLocaleString("en")} readings.</p>
            {result.methodology && <p>{result.methodology}</p>}
            {!!result.training?.contextLimit && <p>Model context is limited to the latest {result.training.contextLimit.toLocaleString("en")} calendar periods before the origin.</p>}
            {!!result.training?.filledCount && <p>{result.training.filledCount} calendar gaps were filled for model input only.</p>}
            {result.comparison?.count ? <>
              <p>Compared with {result.comparison.count} later observed values. These scores belong to this selected origin, not the published backtest.</p>
              <dl>{result.evaluation?.filter(metric => Number.isFinite(metric.value)).map(metric => {
              const id = metric.metric.toLowerCase();
              return <div key={metric.metric}><dt>{isConceptId(id)
                ? <ConceptTerm id={id}>{metric.metric.toUpperCase()}</ConceptTerm>
                : metric.metric.toUpperCase()}</dt><dd>{metric.metric.toLowerCase() === "coverage" ? `${formatNumber.format(metric.value * 100)}%` : formatNumber.format(metric.value)}</dd></div>;
            })}</dl>
            </> : <p>No later observations overlap this forecast yet; it has no empirical score.</p>}
          </div>}
        </section>}
        <div className={styles.controlsBar}>
          <div className={styles.rangeGroup} role="group" aria-label="Observation history range; the displayed forecast is included">
            {(["1M", "6M", "1Y", "5Y", "All", ...(forecast.length ? ["Forecast"] : [])] as Range[]).map(preset => <button
              key={preset} type="button" title={preset === "Forecast" ? "Recent context and the displayed forecast" : preset === "All" ? "All observations and the displayed forecast" : `${preset} of observations and the displayed forecast`} aria-pressed={range === preset && !customRange}
              className={`${styles.rangeBtn} ${range === preset && !customRange ? styles.activeRangeBtn : ""}`}
              onClick={() => { setRange(preset); setCustomRange(null); setHoverDate(null); }}
            >{preset}</button>)}
            {customRange && <button type="button" className={styles.rangeBtn} onClick={() => setCustomRange(null)}>Reset zoom</button>}
          </div>
          <div className={styles.actionGroup}>
            {forecast.length > 0 && <button type="button" aria-pressed={showBand} className={`${styles.toggleBtn} ${showBand ? styles.toggleBtnActive : ""}`} onClick={() => setShowBand(!showBand)}>{interval ? `${interval}% interval` : "Interval"}</button>}
            <button type="button" className={styles.iconBtn} onClick={downloadCSV} aria-label={`Download ${seriesLabel} as CSV`}>CSV ↓</button>
            <button type="button" className={styles.iconBtn} onClick={downloadPNG} aria-label={`Export ${seriesLabel} chart as PNG`}>PNG ↓</button>
          </div>
        </div>
      </>}
      <figure className={styles.figure}>
        <svg ref={svg} viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={compact ? undefined : 0}
          aria-labelledby={`${id}-title ${id}-description`} aria-describedby={compact ? undefined : `${id}-help`}
          className={`${styles.svg} ${compact ? styles.compactSvg : ""}`}
          onKeyDown={compact ? undefined : inspectKeyboard}
          onBlur={() => setHoverDate(null)}
          onPointerMove={compact ? undefined : event => { const px = pointerX(event); if (originDragging.current) moveOriginAt(x.invert(px).getTime()); else if (drag) setDrag({ ...drag, end: px }); else setHoverDate(x.invert(px).getTime()); }}
          onPointerLeave={event => { if (event.pointerType === "mouse" && !drag) setHoverDate(null); }}
          onPointerDown={compact ? undefined : event => {
            const px = pointerX(event);
            if (datasetId && Math.abs(px - originX) <= 14 && event.button === 0) {
              event.preventDefault(); setCustomRange([start, end]); originDragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); moveOriginAt(x.invert(px).getTime()); return;
            }
            setHoverDate(x.invert(px).getTime());
            if (event.pointerType !== "mouse" || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId); setDrag({ start: px, end: px });
          }}
          onPointerUp={compact ? undefined : event => { if (originDragging.current) { originDragging.current = false; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); return; } if (drag && Math.abs(drag.end - drag.start) > 12) { setCustomRange([x.invert(Math.min(drag.start, drag.end)).getTime(), x.invert(Math.max(drag.start, drag.end)).getTime()]); setHoverDate(null); } setDrag(null); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
          onPointerCancel={() => { originDragging.current = false; setDrag(null); }}>
          <title id={`${id}-title`}>{`${seriesLabel}: observations${forecast.length ? " and forecast" : ""}`}</title>
          <desc id={`${id}-description`}>{`${observations.length.toLocaleString("en")} observations in ${unit}. Solid line: measured values. ${forecast.length ? `Dashed line: ${forecast.length}-step ${activeModel ?? "selected model"} forecast fitted through ${origin.date}. Shading: ${bandLabel}, whose nominal level is not a guarantee of coverage.` : ""} Displayed from ${formatDate.format(new Date(start))} to ${formatDate.format(new Date(end))}.`}</desc>
          <defs><clipPath id={`${id}-clip`}><rect x={margin.left} y={margin.top} width={Math.max(0, width - margin.left - margin.right)} height={height - margin.top - margin.bottom} /></clipPath></defs>
          {!compact && y.ticks(5).map(tick => <g key={tick}>
            <line className={styles.gridline} x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} />
            <text className={styles.axisLabel} x={margin.left - 10} y={y(tick)} textAnchor="end" dominantBaseline="middle">{formatNumber.format(tick)}</text>
          </g>)}
          {!compact && xTicks.map(tick => <text key={tick.getTime()} className={styles.axisLabel} x={x(tick)} y={height - margin.bottom + 26} textAnchor="middle">{tickFormat.format(tick)}</text>)}
          <g clipPath={`url(#${id}-clip)`}>
            {showBand && bandPath && <path className={styles.band} d={bandPath} />}
            {forecastPath && <path className={styles.forecastLine} d={forecastPath} />}
            {observedPath && <path className={styles.observedLine} d={observedPath} />}
            {!compact && selection.originIndex < lastIndex && actualPath && <path className={styles.actualLine} d={actualPath} />}
            {sampled.length === 1 && <circle cx={x(new Date(sampled[0].date))} cy={y(sampled[0].value)} r={3} className={styles.observedDot} />}
            {originX >= margin.left && originX <= width - margin.right && (visibleForecast.length > 0 || (!compact && datasetId)) && <g data-forecast-origin="true" className={!compact && datasetId ? styles.draggableOrigin : undefined}>
              <line className={styles.originLine} x1={originX} x2={originX} y1={margin.top} y2={height - margin.bottom} />
              {!compact && datasetId && <><rect x={originX - 14} y={margin.top} width={28} height={height - margin.top - margin.bottom} fill="transparent" style={{ touchAction: "none" }} /><rect className={styles.originHandle} x={originX - 9} y={margin.top} width={18} height={20} rx={3} /><text className={styles.originHandleText} x={originX} y={margin.top + 13} textAnchor="middle">↔</text></>}
            </g>}
            {drag && <rect className={styles.selectionRect} x={Math.min(drag.start, drag.end)} y={margin.top} width={Math.abs(drag.end - drag.start)} height={height - margin.top - margin.bottom} />}
            {hovered && !compact && <g data-inspection="true">
              <line className={styles.crosshair} x1={hoverX} x2={hoverX} y1={margin.top} y2={height - margin.bottom} />
              <circle cx={hoverX} cy={y(hovered.value)} r={4} className={hovered.kind === "Forecast" ? styles.trackerDotForecast : styles.trackerDotObserved} />
            </g>}
          </g>
        </svg>
        {compact ? <div className={styles.compactDates} aria-hidden="true"><span>{tickFormat.format(new Date(start))}</span><span>{tickFormat.format(new Date(end))}</span></div> : <>
          <div className={styles.readout} role="status" aria-live="polite" aria-atomic="true">
            {hovered ? <><span>{formatDate.format(new Date(hovered.date))} · {hovered.kind}</span><strong>{actualAtHover ? `Observed ${formatNumber.format(actualAtHover.value)} ${unit}` : ""}{actualAtHover && forecastAtHover ? " · " : ""}{forecastAtHover ? `Forecast ${formatNumber.format(forecastAtHover.median)} ${unit}` : ""}</strong>{forecastAtHover && <span>{bandLabel}: {formatNumber.format(forecastAtHover.lower)} to {formatNumber.format(forecastAtHover.upper)}</span>}</> : <span>Inspect a point for its exact value.</span>}
          </div>
          <div className={styles.legend} aria-label="Chart legend">
            <span><i className={styles.observedSample} />Observed</span>
            {forecast.length > 0 && <><span><i className={styles.forecastSample} />Forecast</span>{showBand && <span><i className={styles.bandSample} />{bandLabel} · nominal</span>}</>}
          </div>
          <p id={`${id}-help`} className={styles.hint}>Hover or tap to inspect. Focus the chart and use arrow keys to move between values. Drag the origin handle to move the forecast start; drag elsewhere to zoom. Choose Run forecast after changing the origin. Escape resets the view.</p>
          {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
          {exportError && <p className={styles.error} role="alert">{exportError}</p>}
          <AccessibleDataSummary observations={observations} forecast={forecast} unit={unit} seriesLabel={seriesLabel} intervalLabel={bandLabel} forecastDescription={result ? `Selected ${result.model} forecast from ${result.origin}` : isPublished ? "Published forecast" : "No forecast run for this selection"} />
        </>}
      </figure>
    </div>
  );
}
