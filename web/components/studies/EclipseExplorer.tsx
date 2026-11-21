"use client";

import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { clock, compareEclipse, eclipseCsv, type EclipseStudy, type Reference } from "@/lib/eclipse";
import styles from "./EclipseExplorer.module.css";

const number = (value: number, digits = 0) => value.toLocaleString("en-GB", {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
});
const dayName = (date: string) => `${Number(date.slice(-2))} March`;

export function EclipseExplorer({ study }: { study: EclipseStudy }) {
  const [reference, setReference] = useState<Reference>("mean");
  const [fit, setFit] = useState(true);
  const [placebo, setPlacebo] = useState(false);
  const [closeup, setCloseup] = useState(false);
  const [chartView,setChartView]=useState<"sunlight"|"difference">("sunlight");
  const [minute, setMinute] = useState(650);
  const [width, setWidth] = useState(900);
  const container = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const result = useMemo(() => compareEclipse(study, reference, fit, placebo), [study, reference, fit, placebo]);
  const sensitivity = useMemo(() => placebo ? null : [
    compareEclipse(study, "2015-03-18", fit).deficitEnergy,
    compareEclipse(study, "2015-03-19", fit).deficitEnergy,
  ].sort((a, b) => a - b), [study, fit, placebo]);
  const [start, end] = closeup ? [540, 720] : [420, 960];
  const points = result.points.filter(p => p.minute >= start && p.minute <= end);
  const selectedMinute = Math.min(end, Math.max(start, minute));
  const selected = points.find(p => p.minute === selectedMinute) ?? points[0];
  const left = width < 420 ? 44 : 56;
  const right = width - 16;
  const top = 28;
  const height = width < 500 ? 240 : 300;
  const bottom = height - 32;
  const differenceHeight = height;
  const differenceBottom = differenceHeight - 32;
  const x = (m: number) => left + (m - start) / (end - start) * (right - left);
  const yMax = Math.ceil(Math.max(...points.flatMap(p => [p.observed, p.baseline])) / 200) * 200;
  const yMin = Math.min(0, Math.floor(Math.min(...points.map(p => p.observed)) / 100) * 100);
  const y = (value: number) => bottom - (value - yMin) / (yMax - yMin) * (bottom - top);
  const dMax = Math.max(100, Math.ceil(Math.max(...points.map(p => p.deficit)) / 100) * 100);
  const dMin = Math.min(-100, Math.floor(Math.min(...points.map(p => p.deficit)) / 100) * 100);
  const dy = (value: number) => differenceBottom - (value - dMin) / (dMax - dMin) * (differenceBottom - top);
  const line = (value: (p: typeof points[number]) => number, scale: (value: number) => number) =>
    points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.minute).toFixed(2)},${scale(value(p)).toFixed(2)}`).join(" ");
  const observedPath = line(p => p.observed, y);
  const baselinePath = line(p => p.baseline, y);
  const differencePath = line(p => p.deficit, dy);
  const differenceArea = `${differencePath} L${x(end)},${dy(0)} L${x(start)},${dy(0)} Z`;
  const gapArea = `${baselinePath} ${points.toReversed().map(p => `L${x(p.minute).toFixed(2)},${y(p.observed).toFixed(2)}`).join(" ")} Z`;
  const xTicks = closeup ? [540, 600, 660, 720] : [420, 540, 660, 780, 900];
  const yTicks = Array.from({ length: Math.floor((yMax - yMin) / 200) + 1 }, (_, i) => yMin + i * 200);
  const dTicks = [dMin, 0, dMax];
  const refLabel = result.referenceDates.map(dayName).join(" + ");
  const inspect = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const coordinate = (event.clientX - rect.left) * width / rect.width;
    setMinute(Math.max(start, Math.min(end, Math.round((start + (coordinate - left) / (right - left) * (end - start)) / 10) * 10)));
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([eclipseCsv(study, result, fit)], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `jena-${result.target}-${fit ? "fitted" : "raw"}-comparison.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-labelledby="explorer-title" className={styles.explorer}>
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="explorer-title">Compare the sunlight.</h2>
        </div>

      </div>

      <div className={styles.resultHeading}>
        <h3>Under this comparison</h3>
        <span>09:00–12:00 · {dayName(result.target)} 2015</span>
      </div>
      <dl className={styles.results} aria-label="Comparison results">
        <div><dt><ConceptTerm id="energy-shortfall"/></dt><dd><span className={styles.resultValue} data-testid="energy">{number(result.deficitEnergy)}</span> <span>Wh/m²</span><small>Relative to the chosen <ConceptTerm id="comparison-reference">reference</ConceptTerm></small></dd></div>
        <div><dt>Share of comparison energy</dt><dd><span className={styles.resultValue} data-testid="percent">{result.percent === null ? "—" : number(result.percent, 1)}</span><span>%</span><small>Across the analysis window</small></dd></div>

      </dl>
      <p className={styles.interpretation}>
        {sensitivity
          ? <>Reference-day range: {number(sensitivity[0])}–{number(sensitivity[1])} Wh/m² with this adjustment; not a confidence interval.</>
          : <>A negative integrated shortfall means the measured day received more energy than its comparison. The method retains that result rather than forcing an apparent loss.</>}
        {" "}Weather differences remain uncontrolled.
      </p>

      <div className={styles.controls}>
        <div>
          <label htmlFor={`${id}-reference`}>Reference day</label>
          <select id={`${id}-reference`} value={placebo ? "2015-03-18" : reference} disabled={placebo} onChange={event => setReference(event.target.value as Reference)}>
            <option value="mean">Mean of 18 + 19 March</option>
            <option value="2015-03-18">18 March</option>
            <option value="2015-03-19">19 March</option>
          </select>
        </div>
        <details className={styles.options}>
          <summary>More comparison options</summary>
          <fieldset><legend className="visually-hidden">Build the comparison</legend>
        <div>
          <label htmlFor={`${id}-day`}>Day to examine</label>
          <select id={`${id}-day`} value={placebo ? "placebo" : "eclipse"} onChange={event => setPlacebo(event.target.value === "placebo")}>
            <option value="eclipse">20 March · eclipse</option>
            <option value="placebo">19 March · no eclipse</option>
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-adjustment`}>Adjustment</label>
          <select id={`${id}-adjustment`} value={fit ? "fitted" : "raw"} onChange={event => setFit(event.target.value === "fitted")}>
            <option value="fitted">Match surrounding hours</option>
            <option value="raw">None · original readings</option>
          </select>
        </div>
          </fieldset>
        </details>
      </div>
      {placebo&&<p className={styles.experimentNote} role="status">No-eclipse check: 19 March against 18 March. A difference can arise from weather or comparison error.</p>}

      <div className={styles.plotToolbar}>
        <div className={styles.view} role="group" aria-label="Chart view">
          <button type="button" aria-pressed={chartView==='sunlight'} onClick={()=>setChartView('sunlight')}>Sunlight</button>
          <button type="button" aria-pressed={chartView==='difference'} onClick={()=>setChartView('difference')}>Difference</button>
        </div>
        <div className={styles.legend} aria-label="Chart legend">
          {chartView==='sunlight'?<><span><i className={styles.observedKey} />Measured · {dayName(result.target)}</span>
          <span><i className={styles.comparisonKey} />{fit ? "Fitted comparison" : "Unadjusted comparison"}</span></>:<span><i className={styles.differenceKey}/>Comparison minus measured</span>}
        </div>
        <button type="button" aria-label={closeup?"Show surrounding hours":"Zoom to 09:00–12:00"} aria-pressed={closeup} onClick={() => setCloseup(value => !value)}>
          {closeup ? "Full window" : "09:00–12:00"}
        </button>
      </div>

      <div ref={container} className={styles.plots}>
        <figure className={styles.figure} hidden={chartView!=="sunlight"}>
          <figcaption>Incoming sunlight <small>W/m²</small></figcaption>
          <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img"
            aria-labelledby={`${id}-record-title ${id}-record-desc`} onPointerMove={inspect} onPointerDown={inspect}>
            <title id={`${id}-record-title`}>{`Measured sunlight and ${fit ? "fitted" : "unadjusted"} comparison on ${dayName(result.target)} 2015`}</title>
            <desc id={`${id}-record-desc`}>{`Ten-minute incoming shortwave readings. The solid line is observed; the dashed line uses ${refLabel}. The shaded analysis window is 09:00 to 12:00 in the source clock, not verified eclipse contacts. Inspect values with the time slider or data table below.`}</desc>
            <rect x={x(540)} y={top} width={x(720) - x(540)} height={bottom - top} className={styles.window} />
            {yTicks.map(value => <g key={value}>
              <line x1={left} x2={right} y1={y(value)} y2={y(value)} className={styles.grid} />
              <text x={left - 10} y={y(value) + 4} textAnchor="end" className={styles.tick}>{value}</text>
            </g>)}
            <path d={gapArea} className={styles.gap} />
            <path d={baselinePath} className={styles.comparison} />
            <path d={observedPath} className={styles.observed} />
            <line x1={x(selected.minute)} x2={x(selected.minute)} y1={top} y2={bottom} className={styles.cursor} />
            <circle cx={x(selected.minute)} cy={y(selected.observed)} r="4" className={styles.observedDot} />
            <circle cx={x(selected.minute)} cy={y(selected.baseline)} r="4" className={styles.comparisonDot} />
            {xTicks.map(value => <text key={value} x={x(value)} y={height - 8} textAnchor="middle" className={styles.tick}>{clock(value)}</text>)}
            <text x={(x(540) + x(720)) / 2} y={15} textAnchor="middle" className={styles.windowLabel}>09:00–12:00 analysis window</text>
          </svg>
        </figure>

        <figure className={styles.figure} hidden={chartView!=="difference"}>
          <figcaption>Comparison minus measured <small>W/m² · positive = less sunlight received</small></figcaption>
          <svg width="100%" height={differenceHeight} viewBox={`0 0 ${width} ${differenceHeight}`} role="img"
            aria-labelledby={`${id}-difference-title ${id}-difference-desc`} onPointerMove={inspect} onPointerDown={inspect}>
            <title id={`${id}-difference-title`}>Signed difference between comparison and observed sunlight</title>
            <desc id={`${id}-difference-desc`}>{`Positive values are a shortfall relative to the comparison. Negative values mean more sunlight than the comparison. Both are retained. The integral over 09:00–12:00 is ${number(result.deficitEnergy)} watt-hours per square metre.`}</desc>
            <rect x={x(540)} y={top} width={x(720) - x(540)} height={differenceBottom - top} className={styles.window} />
            {dTicks.map(value => <g key={value}>
              <line x1={left} x2={right} y1={dy(value)} y2={dy(value)} className={value === 0 ? styles.zero : styles.grid} />
              <text x={left - 10} y={dy(value) + 4} textAnchor="end" className={styles.tick}>{value}</text>
            </g>)}
            <path d={differenceArea} className={styles.gap} />
            <path d={differencePath} className={styles.difference} />
            <line x1={x(selected.minute)} x2={x(selected.minute)} y1={top} y2={differenceBottom} className={styles.cursor} />
            <circle cx={x(selected.minute)} cy={dy(selected.deficit)} r="4" className={styles.comparisonDot} />
            {xTicks.map(value => <text key={value} x={x(value)} y={differenceHeight - 8} textAnchor="middle" className={styles.tick}>{clock(value)}</text>)}
          </svg>
        </figure>
      </div>

      <div className={styles.inspector}>
        <label htmlFor={`${id}-time`}>Inspect the record <strong>{clock(selected.minute)}</strong></label>
        <input id={`${id}-time`} type="range" min={start} max={end} step={10} value={selectedMinute}
          onChange={event => setMinute(Number(event.target.value))}
          aria-valuetext={`${clock(selected.minute)}, source clock. Measured ${number(selected.observed, 1)}, comparison ${number(selected.baseline, 1)}, difference ${number(selected.deficit, 1)} watts per square metre.`} />
        <dl className={styles.readout}>
          <div><dt>Measured</dt><dd>{number(selected.observed, 1)} <span>W/m²</span></dd></div>
          <div><dt>Comparison</dt><dd>{number(selected.baseline, 1)} <span>W/m²</span></dd></div>
          <div><dt>Difference</dt><dd>{number(selected.deficit, 1)} <span>W/m²</span></dd></div>
        </dl>
      </div>
      <p className={styles.clockNote}>Source clock: its time zone and averaging convention are unverified. The shaded window is the original 09:00–12:00 analysis window.</p>

      <details className={styles.details}>
        <summary>Inspect the calculation</summary>
        <div className={styles.calculation}>
          <p>Largest sampled shortfall: <strong>{number(result.maximum.deficit)} W/m²</strong> at {clock(result.maximum.minute)} in the source clock.</p>
          <p>The reference is {refLabel} 2015{result.referenceDates.length > 1 ? ", averaged at each clock time" : ""}. {fit
            ? <>A single scale factor of <strong>{number(result.scale, 4)}</strong> matches the target day in 07:30–08:50 and 12:10–13:30, outside the analysis window. No 09:00–12:00 target values enter the fit.</>
            : <>No adjustment is applied; the scale factor is 1.</>}</p>
          <p>Mismatch in those surrounding hours is <strong>{number(result.outsideRmse, 1)} W/m²</strong> (root mean square error). This measures comparison fit, not uncertainty in the eclipse effect.</p>
          <p>Energy is the trapezoidal integral of the ten-minute readings, using elapsed hours. Shortfall = comparison energy ({number(result.baselineEnergy, 1)} Wh/m²) − measured energy ({number(result.observedEnergy, 1)} Wh/m²). Negative differences remain in the total. Linear interpolation between samples is an approximation; the source&apos;s interval convention is unverified.</p>
        </div>
      </details>
      <div className={styles.dataActions}>
        <button type="button" onClick={download}>Download this comparison · CSV ↓</button>
        <span>144 original readings + the current calculation</span>
      </div>
      <details className={styles.details}>
        <summary>Read the analysis window as a table</summary>
        <div className={styles.tableScroll}>
          <table>
            <caption>{dayName(result.target)} 2015 · source clock · comparison using {refLabel}. Values in W/m².</caption>
            <thead><tr><th scope="col">Time</th><th scope="col">Measured</th><th scope="col">Comparison</th><th scope="col">Difference</th></tr></thead>
            <tbody>{result.points.filter(p => p.minute >= 540 && p.minute <= 720).map(p => <tr key={p.minute}>
              <th scope="row">{clock(p.minute)}</th><td>{number(p.observed, 2)}</td><td>{number(p.baseline, 2)}</td><td>{number(p.deficit, 2)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
