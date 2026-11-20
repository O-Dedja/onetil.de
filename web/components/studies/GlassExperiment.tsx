'use client';

import { useEffect, useRef, useState } from 'react';
import { CENTER, DIRECTIONS, INITIAL_FRAME, edgeAngles, frameArc, initialBatch, moveTo, sampleBatch, warmArcs, warmExitTotal, type Point } from '@/lib/stained-glass';
import { GlassPane } from './GlassPane';
import styles from '@/app/studies/stained-glass/glass.module.css';

const format = new Intl.NumberFormat('en-US');
const degrees = (value: number) => value.toFixed(1) + ' °C';

export function GlassExperiment() {
  const [frame, setFrame] = useState(INITIAL_FRAME);
  const [probe, setProbe] = useState(CENTER);
  const [batch, setBatch] = useState(initialBatch);
  const [traces, setTraces] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function addWalks(count: number) {
    const next = sampleBatch(count);
    setBatch(old => ({ path: next.path, angles: old.angles.concat(next.angles).sort((a, b) => a - b) }));
    setTraces(n => n + 1);
  }
  function run() {
    if (busy) return;
    setBusy(true);
    let remaining = 1000;
    function advance() {
      addWalks(200);
      remaining -= 200;
      if (remaining) timer.current = setTimeout(advance, 140);
      else setBusy(false);
    }
    advance();
  }
  function place(p: Point) {
    const scale = Math.max(1, Math.hypot(p.x, p.y) / .955);
    setProbe({ x: p.x / scale, y: p.y / scale });
  }
  function flip(index: number) {
    setFrame(old => old.map((value, i) => i === index ? !value : value));
  }
  function reset() {
    clearTimeout(timer.current);
    setBusy(false);
    setFrame(INITIAL_FRAME);
    setProbe(CENTER);
    setBatch(initialBatch());
    setTraces(0);
  }

  const n = batch.angles.length;
  const warm = warmArcs(frame);
  const edges = edgeAngles(probe);
  const hits = warmExitTotal(edges, warm, batch.angles);
  const p = hits / n;
  const mappedPath = batch.path.map(z => moveTo(z, probe));
  const last = frameArc(mappedPath[mappedPath.length - 1]);
  const exact = 40 * warmExitTotal(edges, warm);
  // Wilson score interval for the warm-exit probability of independent walks.
  const z = 1.959964, denominator = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denominator;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denominator;
  const uniform = frame.every(t => t === frame[0]);
  const interval = uniform ? degrees(40 * p) : `${(40 * Math.max(0, center - half)).toFixed(1)}–${degrees(40 * Math.min(1, center + half))}`;

  return <>
    <section className={styles.experiment} aria-label="Monte Carlo heat experiment">
      <figure className={styles.figure}>
        <GlassPane frame={frame} probe={probe} path={mappedPath} traceId={traces} angles={batch.angles} setProbe={place} flip={flip}/>
        <figcaption><span>0 °C</span><span aria-hidden="true" className={styles.scale}/><span>40 °C</span><span className={styles.legendTitle}>Pane temperature</span></figcaption>
      </figure>
      <div className={styles.readout}>
        <p className="eyebrow">At the probe</p>
        <output className={styles.result} data-testid="glass-estimate">{degrees(40 * p)}</output>
        <p className={styles.interval}>95% sampling interval <strong>{interval}</strong></p>
        <div className={styles.rule}/>
        <p className={styles.walkCount}><strong data-testid="walk-count">{format.format(n)}</strong> walks</p>
        <div className={styles.bar} aria-hidden="true"><span style={{ width: (100 * p) + '%' }}/></div>
        <div className={styles.hits}><span>{format.format(hits)} warm exits</span><span>{format.format(n - hits)} cool</span></div>
        <div className={styles.actions}>
          <button type="button" onClick={() => addWalks(1)} disabled={busy}>Trace one walk</button>
          <button type="button" className={styles.primary} onClick={run} disabled={busy}>{busy ? 'Sampling…' : 'Run 1,000 walks'}</button>
        </div>
        <p className={styles.caption}>The white line joins one walk’s crossings. It reached the {DIRECTIONS[last].toLowerCase()} frame at <strong>{frame[last] ? 40 : 0} °C</strong>.</p>
        <button type="button" className={styles.reset} onClick={reset}>Reset experiment</button>
      </div>
    </section>
    <p className={styles.help} id="probe-help">Click the glass to move the probe. Click a frame section to switch it between 0 and 40 °C. With the probe focused, use the arrow keys to move or Home to return to the center.</p>
    <details className={styles.method}>
      <summary>Why the average works</summary>
      <p>Imagine a thin, uniform pane with insulated faces and no internal heat source. Once its temperature settles, each interior point takes the average temperature of a small circle around it. Following that averaging rule outward leads to the frame. The mean temperature where random walks first reach the frame solves Laplace’s equation inside the pane.</p>
      <p>At the center, every frame section is equally likely. Four warm sections out of eight give exactly 20 °C. At the current probe, the disk’s exact solution is <strong data-testid="glass-exact">{degrees(exact)}</strong>. Compare it with the walk average above.</p>
      <p>The simulation starts with 64 reproducible walks. Each new run draws fresh, independent exits. A disk transformation lets every point reuse those random draws, so the whole color field updates together. The illustrated walk samples five successive circle crossings. The fine leadwork is decorative.</p>
      <p>The interval uses the Wilson score formula for the share of warm exits at a fixed probe and sample size, scaled to degrees. More walks generally narrow it.</p>
      <a href="https://mathworld.wolfram.com/PoissonIntegral.html">The Poisson integral for a disk ↗</a>
    </details>
  </>;
}
