"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { factorization, primeTable, spiralPoints, PRIME_LIMIT, WINDOW_SIZE } from "@/lib/primes";
import styles from "./page.module.css";

const TABLE = primeTable(PRIME_LIMIT + 200);
const SPIRAL = spiralPoints(WINDOW_SIZE);
const format = (n: number) => n.toLocaleString("en-US");
const MAX_START = PRIME_LIMIT - WINDOW_SIZE + 1;

function nextPrime(n: number) {
  let next = n + 1;
  while (!TABLE.prime[next]) next++;
  return next;
}

export function PrimeExplorer() {
  const id = useId();
  const [start, setStart] = useState(1);
  const [width, setWidth] = useState(40);
  const [layout, setLayout] = useState("rows");
  const [colour, setColour] = useState("gap");
  const [selected, setSelected] = useState(1);
  const [playing, setPlaying] = useState(false);
  const end = start + WINDOW_SIZE - 1;
  const count = TABLE.count[end] - TABLE.count[start - 1];
  const focused = selected >= start && selected <= end ? selected : start;
  const prime = Boolean(TABLE.prime[focused]);
  const next = nextPrime(focused);
  const columns = layout === "rows" ? width : 41;
  const rows = layout === "rows" ? Math.ceil(WINDOW_SIZE / width) : 41;
  const size = 660;
  const cell = (size - 40) / Math.max(columns, rows);
  const left = (size - columns * cell) / 2;
  const top = (size - rows * cell) / 2;
  const points = useMemo(() => Array.from({ length: WINDOW_SIZE }, (_, i) => {
    const n = start + i;
    const isPrime = Boolean(TABLE.prime[n]);
    const gap = isPrime ? nextPrime(n) - n : 0;
    const twin = isPrime && (Boolean(TABLE.prime[n - 2]) || Boolean(TABLE.prime[n + 2]));
    const position = layout === "rows" ? [i % width, Math.floor(i / width)] : [SPIRAL[i][0] + 20, SPIRAL[i][1] + 20];
    const tone = colour === "twins" ? twin ? "twin" : "prime" : gap <= 4 ? "short" : gap <= 12 ? "medium" : "long";
    return { n, isPrime, tone, x: left + (position[0] + .5) * cell, y: top + (position[1] + .5) * cell };
  }), [start, width, layout, colour, left, top, cell]);

  function move(value: number) {
    const clamped = Math.max(1, Math.min(MAX_START, Math.round(value)));
    setStart(clamped);
    setSelected(clamped);
  }

  useEffect(() => {
    if (!playing || start === MAX_START) return;
    const timer = window.setInterval(() => {
      setStart(current => {
        const next = Math.min(MAX_START, current + 80);
        return next;
      });
    }, 150);
    return () => window.clearInterval(timer);
  }, [playing, start]);

  const focusPoint = points[focused - start];
  function inspect(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) * size / box.width;
    const y = (event.clientY - box.top) * size / box.height;
    const nearest = points.reduce((best, point) => Math.hypot(point.x - x, point.y - y) < Math.hypot(best.x - x, best.y - y) ? point : best);
    setSelected(nearest.n);
  }
  const pi = TABLE.count[end];
  const estimate = end / Math.log(end);
  const chart = Array.from({ length: 180 }, (_, i) => {
    const x = 2 + Math.floor((end - 2) * i / 179);
    return { x: 35 + 350 * (x - 2) / (end - 2), actual: 175 - 150 * TABLE.count[x] / pi, estimate: 175 - 150 * (x / Math.log(x)) / pi };
  });
  return <section aria-label="Prime number explorer">
    <div className={styles.toolbar}>
      <div role="group" aria-label="Arrangement">{["rows", "spiral"].map(value => <button key={value} aria-pressed={layout === value} onClick={() => setLayout(value)}>{value === "rows" ? "Rows" : "Spiral"}</button>)}</div>
      <div className={styles.colour}><label htmlFor={id + "-colour"}>Colour</label> <select id={id + "-colour"} value={colour} onChange={e => setColour(e.target.value)}><option value="gap">Next prime gap</option><option value="twins">Twin primes</option></select></div>
      <button onClick={() => { setPlaying(false); move(1); setWidth(40); }}>Reset</button>
    </div>
    <div className={styles.stage}>
      <div className={styles.field}>
        <div className={styles.extent}><span>{format(start)}</span><span>{format(end)}</span></div>
        <svg viewBox="0 0 660 660" className={styles.map} role="img" tabIndex={0}
          aria-label={`Prime numbers from ${start} to ${end}. Arrow keys inspect integers, Home and End select the window edges.`}
          onPointerDown={inspect} onPointerMove={e => { if (e.pointerType === "mouse" || e.buttons) inspect(e); }}
          onKeyDown={e => {
            const targets: Record<string, number> = { ArrowRight: focused + 1, ArrowLeft: focused - 1, ArrowDown: focused + width, ArrowUp: focused - width, Home: start, End: end };
            if (!(e.key in targets)) return;
            e.preventDefault();
            setSelected(Math.max(start, Math.min(end, targets[e.key])));
          }}>
          {points.map(point => <circle key={point.n - start} cx={point.x} cy={point.y} r={point.isPrime ? Math.max(2, cell * .28) : .85}
            className={point.isPrime ? styles[point.tone] : styles.composite} />)}
          <circle cx={focusPoint.x} cy={focusPoint.y} r={cell * .45} className={styles.selection} />
        </svg>
        <div className={styles.legend}>{colour === "gap" ? <><span><i className={styles.short}/> Gap 1–4</span><span><i className={styles.medium}/> 6–12</span><span><i className={styles.long}/> 14+</span></> : <><span><i className={styles.twin}/> Twin prime</span><span><i className={styles.prime}/> Other prime</span></>}</div>
      </div>
      <aside className={styles.readout}>
        <p className={styles.kicker}>Inside this window</p>
        <div className={styles.total}><strong>{format(count)}</strong><span>primes in 1,600 integers</span></div>
        <p className={styles.density}>{(count / WINDOW_SIZE * 100).toFixed(1)}% prime</p>
        <div className={styles.inspector} aria-live={playing ? "off" : "polite"}>
          <h2>{format(focused)}</h2>
          <p>{focused === 1 ? "1 has only one positive divisor." : prime ? "Prime · divisible only by 1 and itself." : factorization(focused).map(format).join(" × ")}</p>
          {prime && <p>Next prime {format(next)} · gap {next - focused}</p>}
        </div>
        <h2 className={styles.chartTitle}>Primes up to {format(end)}</h2>
        <dl className={styles.counts}><div><dt>Exact count π(x)</dt><dd>{format(pi)}</dd></div><div><dt>Approximation x / log x</dt><dd>{format(Math.round(estimate))}</dd></div></dl>
        <svg className={styles.chart} viewBox="0 0 410 205" role="img" aria-label={`Count of primes up to ${end}, ${pi}, compared with x divided by natural log x, approximately ${Math.round(estimate)}.`}>
          <path d="M35 20V175H385" className={styles.axis} />
          <polyline points={chart.map(p => `${p.x},${p.actual}`).join(" ")} className={styles.actual} />
          <polyline points={chart.map(p => `${p.x},${p.estimate}`).join(" ")} className={styles.approximation} />
          <text x="35" y="196">2</text><text x="385" y="196" textAnchor="end">{format(end)}</text>
          <text x="30" y="26" textAnchor="end">{pi >= 1000 ? (pi / 1000).toFixed(1) + "k" : pi}</text><text x="30" y="175" textAnchor="end">0</text>
        </svg>
        <p className={styles.caption}>Solid · exact count　Dashed · approximation</p>
      </aside>
    </div>
    <div className={styles.navigation}>
      <button disabled={start === MAX_START && !playing} onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
      <label htmlFor={id + "-start"}>Starting integer <input id={id + "-start"} type="number" min={1} max={MAX_START} value={start}
        onChange={e => { setPlaying(false); if (e.target.value) move(Number(e.target.value)); }}/></label>
      <input aria-label="Move through the integers" type="range" min={1} max={MAX_START} value={start} onChange={e => { setPlaying(false); move(Number(e.target.value)); }}/>
      <div className={styles.jumps}>{[1, 10000, 100000, MAX_START].map(n => <button key={n} onClick={() => { setPlaying(false); move(n); }}>{n === MAX_START ? "Near 1 million" : format(n)}</button>)}</div>
      {layout === "rows" && <label className={styles.width}>Integers per row <input aria-label="Integers per row" type="range" min={24} max={80} value={width} onChange={e => setWidth(Number(e.target.value))}/><output>{width}</output></label>}
    </div>
  </section>;
}
