"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { scaleLinear, scaleTime } from "d3-scale";
import { line as d3line, area as d3area, curveMonotoneX } from "d3-shape";
import type { ForecastPoint, ObservationPoint } from "@/lib/types";
import { downsampleLTTB, sliceAndDownsample } from "@/lib/downsample";
import { AccessibleDataSummary } from "./AccessibleDataSummary";
import styles from "./TimeSeriesChart.module.css";

interface TimeSeriesChartProps {
  observations: ObservationPoint[];
  forecast?: ForecastPoint[];
  unit: string;
  seriesLabel: string;
  caption?: string;
  /** Smaller, axis-free rendering for grid cards (the homepage). */
  compact?: boolean;
}

const WIDTH = 960;
const HEIGHT = 440;
const MARGIN = { top: 32, right: 32, bottom: 44, left: 60 };
const COMPACT_HEIGHT = 220;
const COMPACT_MARGIN = { top: 12, right: 12, bottom: 12, left: 12 };

type RangePreset = "1M" | "6M" | "1Y" | "5Y" | "Max" | "Forecast";

export function TimeSeriesChart({
  observations,
  forecast = [],
  unit,
  seriesLabel,
  caption,
  compact = false,
}: TimeSeriesChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Filter state for zoom / range selection
  const [activeRange, setActiveRange] = useState<RangePreset>("Max");
  const [customRange, setCustomRange] = useState<{ start: Date; end: Date } | null>(null);
  const [showConfidenceBand, setShowConfidenceBand] = useState<boolean>(true);

  // Brush / Drag selection state
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStartX, setDragStartX] = useState<number | null>(null);
  const [dragCurrentX, setDragCurrentX] = useState<number | null>(null);

  // Hover tooltip state
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverType, setHoverType] = useState<"observation" | "forecast" | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number } | null>(null);

  if (observations.length === 0) {
    return <p className={styles.empty}>No observations yet for {seriesLabel}.</p>;
  }

  const height = compact ? COMPACT_HEIGHT : HEIGHT;
  const margin = compact ? COMPACT_MARGIN : MARGIN;

  // Compute total available date boundaries
  const allObsDates = useMemo(() => observations.map((d) => new Date(d.date)), [observations]);
  const minObsDate = allObsDates[0];
  const maxObsDate = allObsDates[allObsDates.length - 1];

  const allForecastDates = useMemo(() => forecast.map((d) => new Date(d.date)), [forecast]);
  const maxForecastDate = allForecastDates.length > 0 ? allForecastDates[allForecastDates.length - 1] : maxObsDate;

  // Determine active view date range
  const { viewStartDate, viewEndDate } = useMemo(() => {
    if (customRange) {
      return { viewStartDate: customRange.start, viewEndDate: customRange.end };
    }

    if (activeRange === "Max" || compact) {
      return { viewStartDate: minObsDate, viewEndDate: maxForecastDate };
    }

    const anchorDate = maxForecastDate;
    let start = new Date(anchorDate);

    switch (activeRange) {
      case "1M":
        start.setMonth(start.getMonth() - 1);
        break;
      case "6M":
        start.setMonth(start.getMonth() - 6);
        break;
      case "1Y":
        start.setFullYear(start.getFullYear() - 1);
        break;
      case "5Y":
        start.setFullYear(start.getFullYear() - 5);
        break;
      case "Forecast":
        // Context window: last 15% of observations + full forecast
        const obsSpanMs = maxObsDate.getTime() - minObsDate.getTime();
        const forecastSpanMs = maxForecastDate.getTime() - maxObsDate.getTime();
        const lookbackMs = Math.max(forecastSpanMs * 2, obsSpanMs * 0.15);
        start = new Date(maxObsDate.getTime() - lookbackMs);
        break;
    }

    if (start < minObsDate) start = minObsDate;
    return { viewStartDate: start, viewEndDate: maxForecastDate };
  }, [activeRange, customRange, compact, minObsDate, maxObsDate, maxForecastDate]);

  // Downsample observations within current view window for 60fps performance
  const displayObservations = useMemo(() => {
    if (compact) {
      return downsampleLTTB(observations, 160);
    }
    // High-performance downsampling for overview, full fidelity for zoomed windows
    return sliceAndDownsample(observations, viewStartDate, viewEndDate, 1200);
  }, [observations, viewStartDate, viewEndDate, compact]);

  // Filter forecast points within view
  const displayForecast = useMemo(() => {
    if (forecast.length === 0) return [];
    return forecast.filter((f) => {
      const d = new Date(f.date);
      return d >= viewStartDate && d <= viewEndDate;
    });
  }, [forecast, viewStartDate, viewEndDate]);

  // Combined dates and values for scales
  const activeObsDates = useMemo(
    () => displayObservations.map((d) => new Date(d.date)),
    [displayObservations]
  );
  const activeForecastDates = useMemo(
    () => displayForecast.map((d) => new Date(d.date)),
    [displayForecast]
  );

  const allActiveValues = useMemo(() => {
    const obsVals = displayObservations.map((d) => d.value);
    const fcVals = displayForecast.flatMap((d) =>
      showConfidenceBand ? [d.lower, d.upper, d.median] : [d.median]
    );
    const combined = [...obsVals, ...fcVals];
    return combined.length > 0 ? combined : [0, 1];
  }, [displayObservations, displayForecast, showConfidenceBand]);

  const valueExtent = useMemo(() => {
    const min = Math.min(...allActiveValues);
    const max = Math.max(...allActiveValues);
    const pad = (max - min) * 0.12 || 1;
    return [min - pad, max + pad];
  }, [allActiveValues]);

  // D3 Scales
  const xScale = useMemo(() => {
    return scaleTime()
      .domain([viewStartDate, viewEndDate])
      .range([margin.left, WIDTH - margin.right]);
  }, [viewStartDate, viewEndDate, margin]);

  const yScale = useMemo(() => {
    return scaleLinear()
      .domain(valueExtent)
      .range([height - margin.bottom, margin.top]);
  }, [valueExtent, height, margin]);

  // Shape generators
  const observedLine = useMemo(() => {
    if (displayObservations.length === 0) return null;
    return d3line<ObservationPoint>()
      .x((d) => xScale(new Date(d.date)))
      .y((d) => yScale(d.value))
      .curve(curveMonotoneX)(displayObservations);
  }, [displayObservations, xScale, yScale]);

  // Bridge point to cleanly connect observation to forecast line
  const bridgePoint: ForecastPoint | null = useMemo(() => {
    if (displayObservations.length === 0 || displayForecast.length === 0) return null;
    const lastObs = displayObservations[displayObservations.length - 1];
    return {
      date: lastObs.date,
      median: lastObs.value,
      lower: lastObs.value,
      upper: lastObs.value,
    };
  }, [displayObservations, displayForecast]);

  const forecastSeries = useMemo(() => {
    return bridgePoint ? [bridgePoint, ...displayForecast] : displayForecast;
  }, [bridgePoint, displayForecast]);

  const forecastLine = useMemo(() => {
    if (displayForecast.length === 0) return null;
    return d3line<ForecastPoint>()
      .x((d) => xScale(new Date(d.date)))
      .y((d) => yScale(d.median))
      .curve(curveMonotoneX)(forecastSeries);
  }, [forecastSeries, displayForecast, xScale, yScale]);

  const forecastBand = useMemo(() => {
    if (!showConfidenceBand || displayForecast.length === 0) return null;
    return d3area<ForecastPoint>()
      .x((d) => xScale(new Date(d.date)))
      .y0((d) => yScale(d.lower))
      .y1((d) => yScale(d.upper))
      .curve(curveMonotoneX)(forecastSeries);
  }, [showConfidenceBand, forecastSeries, displayForecast, xScale, yScale]);

  // Ticks & origin
  const yTicks = useMemo(() => (compact ? [] : yScale.ticks(5)), [compact, yScale]);
  const xTicks = useMemo(() => {
    if (compact) return [];
    return xScale.ticks(Math.min(7, Math.max(3, displayObservations.length + displayForecast.length)));
  }, [compact, xScale, displayObservations, displayForecast]);

  const originX = useMemo(() => {
    if (activeObsDates.length === 0) return null;
    const lastDate = activeObsDates[activeObsDates.length - 1];
    return xScale(lastDate);
  }, [activeObsDates, xScale]);

  const hasForecast = displayForecast.length > 0;

  // Formatters
  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat("en", { month: "short", year: "2-digit" }),
    []
  );
  const fullDateFmt = useMemo(
    () => new Intl.DateTimeFormat("en", { dateStyle: "medium" }),
    []
  );
  const numFmt = useMemo(
    () => new Intl.NumberFormat("en", { maximumFractionDigits: 2 }),
    []
  );

  // Mouse / Touch Interaction for Tooltip and Brush Zoom
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (compact) return;
      const svg = svgRef.current;
      if (!svg) return;

      const rect = svg.getBoundingClientRect();
      const clientX = e.clientX - rect.left;
      const scaleXCoord = (clientX / rect.width) * WIDTH;

      // Handle drag selection
      if (isDragging) {
        setDragCurrentX(Math.max(margin.left, Math.min(WIDTH - margin.right, scaleXCoord)));
        return;
      }

      // Check bounds
      if (scaleXCoord < margin.left || scaleXCoord > WIDTH - margin.right) {
        setHoverIndex(null);
        setHoverCoords(null);
        return;
      }

      const hoveredDate = xScale.invert(scaleXCoord);
      const hoveredTime = hoveredDate.getTime();

      // Find nearest observation
      let nearestObsIdx = 0;
      let minObsDiff = Infinity;
      displayObservations.forEach((pt, idx) => {
        const diff = Math.abs(new Date(pt.date).getTime() - hoveredTime);
        if (diff < minObsDiff) {
          minObsDiff = diff;
          nearestObsIdx = idx;
        }
      });

      // Find nearest forecast
      let nearestFcIdx = 0;
      let minFcDiff = Infinity;
      displayForecast.forEach((pt, idx) => {
        const diff = Math.abs(new Date(pt.date).getTime() - hoveredTime);
        if (diff < minFcDiff) {
          minFcDiff = diff;
          nearestFcIdx = idx;
        }
      });

      if (minFcDiff < minObsDiff && displayForecast.length > 0) {
        const pt = displayForecast[nearestFcIdx];
        const px = xScale(new Date(pt.date));
        const py = yScale(pt.median);
        setHoverType("forecast");
        setHoverIndex(nearestFcIdx);
        setHoverCoords({ x: px, y: py });
      } else if (displayObservations.length > 0) {
        const pt = displayObservations[nearestObsIdx];
        const px = xScale(new Date(pt.date));
        const py = yScale(pt.value);
        setHoverType("observation");
        setHoverIndex(nearestObsIdx);
        setHoverCoords({ x: px, y: py });
      }
    },
    [compact, isDragging, margin, xScale, yScale, displayObservations, displayForecast]
  );

  const handlePointerLeave = useCallback(() => {
    if (!isDragging) {
      setHoverIndex(null);
      setHoverCoords(null);
      setHoverType(null);
    }
  }, [isDragging]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (compact) return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleXCoord = ((e.clientX - rect.left) / rect.width) * WIDTH;

      if (scaleXCoord >= margin.left && scaleXCoord <= WIDTH - margin.right) {
        setIsDragging(true);
        setDragStartX(scaleXCoord);
        setDragCurrentX(scaleXCoord);
      }
    },
    [compact, margin]
  );

  const handlePointerUp = useCallback(() => {
    if (isDragging && dragStartX !== null && dragCurrentX !== null) {
      const startX = Math.min(dragStartX, dragCurrentX);
      const endX = Math.max(dragStartX, dragCurrentX);

      // Only zoom if the drag distance was at least 15px
      if (endX - startX > 15) {
        const newStart = xScale.invert(startX);
        const newEnd = xScale.invert(endX);
        setCustomRange({ start: newStart, end: newEnd });
        setActiveRange("Max"); // Custom mode
      }
    }
    setIsDragging(false);
    setDragStartX(null);
    setDragCurrentX(null);
  }, [isDragging, dragStartX, dragCurrentX, xScale]);

  const resetZoom = useCallback(() => {
    setCustomRange(null);
    setActiveRange("Max");
    setHoverIndex(null);
    setHoverCoords(null);
  }, []);

  const handlePresetClick = (preset: RangePreset) => {
    setCustomRange(null);
    setActiveRange(preset);
  };

  // CSV Export
  const downloadCSV = useCallback(() => {
    let csv = `Date,Type,Value,Lower_CI,Upper_CI,Unit\n`;
    observations.forEach((o) => {
      csv += `${o.date},Observed,${o.value},,,${unit}\n`;
    });
    forecast.forEach((f) => {
      csv += `${f.date},Forecast,${f.median},${f.lower},${f.upper},${unit}\n`;
    });

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${seriesLabel.toLowerCase().replace(/\s+/g, "_")}_data.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [observations, forecast, unit, seriesLabel]);

  // PNG Export
  const downloadPNG = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const svgBlob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH * 2; // high-dpi
      canvas.height = height * 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(2, 2);
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--paper").trim() || "#f6f6f3";
        ctx.fillRect(0, 0, WIDTH, height);
        ctx.drawImage(image, 0, 0);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `${seriesLabel.toLowerCase().replace(/\s+/g, "_")}_chart.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }, [height, seriesLabel]);

  // Current hovered data point details
  const hoveredPointInfo = useMemo(() => {
    if (hoverIndex === null || !hoverType) return null;
    if (hoverType === "observation" && displayObservations[hoverIndex]) {
      const pt = displayObservations[hoverIndex];
      return {
        type: "Observed",
        date: pt.date,
        value: pt.value,
        lower: null,
        upper: null,
        median: null,
      };
    } else if (hoverType === "forecast" && displayForecast[hoverIndex]) {
      const pt = displayForecast[hoverIndex];
      return {
        type: "Forecast",
        date: pt.date,
        value: null,
        median: pt.median,
        lower: pt.lower,
        upper: pt.upper,
        spread: (pt.upper - pt.lower) / 2,
      };
    }
    return null;
  }, [hoverIndex, hoverType, displayObservations, displayForecast]);

  return (
    <div className={styles.chartWrapper} ref={containerRef}>
      {/* Interactive Controls Bar (Full chart only) */}
      {!compact && (
        <div className={styles.controlsBar}>
          <div className={styles.rangeGroup} role="group" aria-label="Time horizon presets">
            {(["1M", "6M", "1Y", "5Y", "Max", "Forecast"] as RangePreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                className={`${styles.rangeBtn} ${
                  activeRange === preset && !customRange ? styles.activeRangeBtn : ""
                }`}
                onClick={() => handlePresetClick(preset)}
              >
                {preset}
              </button>
            ))}
            {customRange && (
              <button
                type="button"
                className={`${styles.rangeBtn} ${styles.activeRangeBtn}`}
                onClick={resetZoom}
                title="Reset custom zoom"
              >
                Reset Zoom ✕
              </button>
            )}
          </div>

          <div className={styles.actionGroup}>
            {forecast.length > 0 && (
              <button
                type="button"
                className={`${styles.toggleBtn} ${showConfidenceBand ? styles.toggleBtnActive : ""}`}
                onClick={() => setShowConfidenceBand(!showConfidenceBand)}
                title="Toggle 80% confidence interval band"
              >
                <span className={styles.bandSample} />
                80% Band
              </button>
            )}

            <button
              type="button"
              className={styles.iconBtn}
              onClick={downloadCSV}
              title="Download series as CSV"
              aria-label="Download CSV"
            >
              CSV
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={downloadPNG}
              title="Export high-resolution PNG"
              aria-label="Download PNG"
            >
              PNG
            </button>
          </div>
        </div>
      )}

      {/* SVG Canvas */}
      <figure className={styles.figure}>
        <div className={styles.svgContainer}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${height}`}
            role="img"
            aria-labelledby="chart-title chart-desc"
            className={styles.svg}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
          >
            <title id="chart-title">{seriesLabel}</title>
            <desc id="chart-desc">
              {observations.length} observed values in {unit}
              {hasForecast
                ? `, followed by a ${forecast.length}-step forecast with empirical uncertainty interval.`
                : "."}
            </desc>

            {/* Gridlines & Y-axis labels */}
            {yTicks.map((t) => (
              <g key={t}>
                <line
                  x1={margin.left}
                  x2={WIDTH - margin.right}
                  y1={yScale(t)}
                  y2={yScale(t)}
                  className={styles.gridline}
                />
                <text
                  x={margin.left - 10}
                  y={yScale(t)}
                  className={styles.axisLabel}
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {numFmt.format(t)}
                </text>
              </g>
            ))}

            {/* X-axis labels */}
            {xTicks.map((t, i) => (
              <text
                key={i}
                x={xScale(t)}
                y={height - margin.bottom + 22}
                className={styles.axisLabel}
                textAnchor="middle"
              >
                {dateFmt.format(t)}
              </text>
            ))}

            {/* Forecast origin line */}
            {hasForecast && originX !== null && originX >= margin.left && originX <= WIDTH - margin.right && (
              <>
                <line
                  x1={originX}
                  x2={originX}
                  y1={margin.top}
                  y2={height - margin.bottom}
                  className={styles.originLine}
                />
                {!compact && (
                  <text x={originX + 6} y={margin.top + 14} className={styles.originLabel}>
                    forecast →
                  </text>
                )}
              </>
            )}

            {/* Shaded confidence interval band */}
            {forecastBand && <path d={forecastBand} className={styles.band} />}

            {/* Model projection dashed line */}
            {forecastLine && <path d={forecastLine} className={styles.forecastLine} />}

            {/* Historical observation solid line */}
            {observedLine && <path d={observedLine} className={styles.observedLine} />}

            {/* X-axis baseline */}
            {!compact && (
              <line
                x1={margin.left}
                x2={WIDTH - margin.right}
                y1={height - margin.bottom}
                y2={height - margin.bottom}
                className={styles.axisLine}
              />
            )}

            {/* Drag-to-zoom selection overlay */}
            {isDragging && dragStartX !== null && dragCurrentX !== null && (
              <rect
                x={Math.min(dragStartX, dragCurrentX)}
                y={margin.top}
                width={Math.abs(dragCurrentX - dragStartX)}
                height={height - margin.top - margin.bottom}
                className={styles.selectionRect}
              />
            )}

            {/* Interactive Crosshairs & Tracker Dot */}
            {hoverCoords && !compact && (
              <g className={styles.trackerGroup}>
                <line
                  x1={hoverCoords.x}
                  x2={hoverCoords.x}
                  y1={margin.top}
                  y2={height - margin.bottom}
                  className={styles.crosshair}
                />
                <circle
                  cx={hoverCoords.x}
                  cy={hoverCoords.y}
                  r={5}
                  className={
                    hoverType === "forecast"
                      ? styles.trackerDotForecast
                      : styles.trackerDotObserved
                  }
                />
              </g>
            )}
          </svg>

          {/* Precision Floating Tooltip (Plotly-style hover card) */}
          {hoverCoords && hoveredPointInfo && !compact && (
            <div
              className={styles.tooltip}
              style={{
                left: `${(hoverCoords.x / WIDTH) * 100}%`,
                top: `${(hoverCoords.y / height) * 100}%`,
                transform: `translate(${
                  hoverCoords.x > WIDTH * 0.7 ? "-105%" : "12px"
                }, -50%)`,
              }}
            >
              <div className={styles.tooltipHeader}>
                <span className={styles.tooltipDate}>{fullDateFmt.format(new Date(hoveredPointInfo.date))}</span>
                <span
                  className={
                    hoveredPointInfo.type === "Forecast"
                      ? styles.tooltipBadgeForecast
                      : styles.tooltipBadgeObserved
                  }
                >
                  {hoveredPointInfo.type}
                </span>
              </div>

              {hoveredPointInfo.type === "Observed" && (
                <div className={styles.tooltipBody}>
                  <span className={styles.tooltipVal}>
                    {numFmt.format(hoveredPointInfo.value!)}
                  </span>
                  <span className={styles.tooltipUnit}>{unit}</span>
                </div>
              )}

              {hoveredPointInfo.type === "Forecast" && (
                <div className={styles.tooltipBody}>
                  <div className={styles.tooltipRow}>
                    <span className={styles.tooltipLabel}>Median</span>
                    <span className={styles.tooltipValForecast}>
                      {numFmt.format(hoveredPointInfo.median!)} {unit}
                    </span>
                  </div>
                  {showConfidenceBand && (
                    <div className={styles.tooltipInterval}>
                      <span className={styles.tooltipLabel}>80% Interval</span>
                      <span className={styles.tooltipCi}>
                        [{numFmt.format(hoveredPointInfo.lower!)} — {numFmt.format(hoveredPointInfo.upper!)}]
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {caption && <figcaption className={styles.caption}>{caption}</figcaption>}

        {/* Screen Reader & Text Browser Accessible Summary */}
        <AccessibleDataSummary
          observations={observations}
          forecast={forecast}
          unit={unit}
          seriesLabel={seriesLabel}
        />
      </figure>
    </div>
  );
}
