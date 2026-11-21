'use client';

import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CENTER, DIRECTIONS, INITIAL_FRAME, edgeAngles, exitAngle, frameArc, initialBatch, moveTo, sampleWalk, warmArcs, warmExitTotal, type Point } from '@/lib/stained-glass';
import { GlassPane } from './GlassPane';
import styles from '@/app/studies/stained-glass/glass.module.css';

const format = new Intl.NumberFormat('en-US');
const degrees = (value: number) => value.toFixed(1) + ' °C';

type Experiment = ReturnType<typeof initialBatch> & { step: number; pending: boolean; playing: boolean };

function opening(): Experiment {
  const batch = initialBatch();
  return { ...batch, step: batch.path.length - 1, pending: false, playing: false };
}

function seek(state: Experiment, step: number, playing = false): Experiment {
  const end = step === state.path.length - 1;
  const countExit = end && state.pending;
  return {
    ...state,
    step,
    playing: playing && !end,
    pending: state.pending && !end,
    angles: countExit ? [...state.angles, exitAngle(state.path)].sort((a, b) => a - b) : state.angles,
  };
}

export function GlassExperiment({ children }: { children: ReactNode }) {
  const [frame, setFrame] = useState(INITIAL_FRAME);
  const [probe, setProbe] = useState(CENTER);
  const [simulation, setSimulation] = useState(opening);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const { path, step, angles, pending, playing } = simulation;
  const steps = path.length - 1;
  const complete = step === steps;
  useEffect(() => {
    if (!playing) return;
    let animation: number, previous: number | undefined, remainder = 0;
    const duration = Math.min(4900, 1800 + steps * 9);
    function advance(now: number) {
      remainder += Math.min(80, now - (previous ?? now)) * steps / duration;
      previous = now;
      const increment = Math.floor(remainder);
      remainder -= increment;
      if (increment) setSimulation(state => state.playing ? seek(state, Math.min(steps, state.step + increment), true) : state);
      animation = requestAnimationFrame(advance);
    }
    animation = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(animation);
  }, [playing, steps, path]);

  function trace() {
    const next = sampleWalk();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSimulation(state => seek({ ...state, path: next, pending: true }, reduced ? next.length - 1 : 0, !reduced));
  }
  function playback() {
    setSimulation(state => {
      if (state.playing) return { ...state, playing: false };
      return seek(state, state.step === steps ? 0 : state.step, true);
    });
  }
  function run() {
    if (busy || pending) return;
    setBusy(true);
    let remaining = 1000;
    function advance() {
      // The center exits are uniform, so this batch needs only destinations.
      const samples = Array.from({ length: 200 }, () => Math.random());
      setSimulation(state => ({ ...state, angles: state.angles.concat(samples).sort((a, b) => a - b) }));
      remaining -= samples.length;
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
    setSimulation(opening());
  }

  const n = angles.length;
  const warm = warmArcs(frame);
  const edges = edgeAngles(probe);
  const hits = warmExitTotal(edges, warm, angles);
  const p = hits / n;
  const mappedPath = useMemo(() => path.map(z => moveTo(z, probe)), [path, probe]);
  const last = frameArc(mappedPath[steps]);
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
        <GlassPane frame={frame} probe={probe} path={mappedPath} step={step} angles={angles} setProbe={place} flip={flip}/>
        <figcaption><span>0 °C</span><span aria-hidden="true" className={styles.scale}/><span>40 °C</span><span className={styles.legendTitle}>Estimated pane temperature</span></figcaption>
      </figure>
      <div className={styles.readout}>
        <div className={styles.playback}>
          <label htmlFor="walk-step">Walk step <span data-testid="walk-step-count">{step} / {steps}</span></label>
          <button type="button" onClick={playback}>{playing ? 'Pause' : complete ? 'Replay' : 'Play'}</button>
          <input id="walk-step" type="range" min="0" max={steps} step="1" value={step}
            aria-valuetext={`Step ${step} of ${steps}${complete ? ', at the frame' : ''}`}
            onChange={e => { const next = Number(e.target.value); setSimulation(state => seek(state, next)); }}/>
        </div>
        <p className={styles.caption} role="status">{complete
          ? <>Reached the {DIRECTIONS[last].toLowerCase()} frame at <strong>{frame[last] ? 40 : 0} °C</strong>. This exit counts once.</>
          : pending ? 'The walk will contribute its first reading when it reaches the frame.' : 'Reviewing a walk already included in the estimate.'}</p>
        <div className={styles.rule}/>
        <p className="eyebrow">Temperature at the probe</p>
        <output className={styles.result} data-testid="glass-estimate">{degrees(40 * p)}</output>
        <p className={styles.interval}><ConceptTerm id="sampling-interval">95% sampling interval</ConceptTerm> <strong>{interval}</strong></p>
        <p className={styles.walkCount}><strong data-testid="walk-count">{format.format(n)}</strong> completed walks</p>
        <div className={styles.bar} aria-hidden="true"><span style={{ width: (100 * p) + '%' }}/></div>
        <div className={styles.hits}><span>{format.format(hits)} warm exits</span><span>{format.format(n - hits)} cool</span></div>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={trace} disabled={busy || pending}>Trace one walk</button>
          <button type="button" onClick={run} disabled={busy || pending}>{busy ? 'Sampling…' : 'Run 1,000 walks'}</button>
        </div>
        <button type="button" className={styles.reset} onClick={reset}>Reset experiment</button>
      </div>
    </section>
    <p className={styles.help} id="probe-help">Click the glass to move the probe, or use the arrow keys when it has focus. Click a frame section to switch it between 0 and 40 °C.</p>
    <details className={styles.method}>
      <summary>Why the average works</summary>
      {children}
      <p>The exact temperature at the current probe is <strong data-testid="glass-exact">{degrees(exact)}</strong>. At the center, all eight sections are equally likely. With four warm sections, their average is 20 °C.</p>
      <h3>What a step represents</h3>
      <p>Brownian motion is continuous. Each displayed step joins successive exit points from small disks along the path. Near the frame the simulation samples the final exit directly using the disk’s Poisson kernel. The steps count sampled locations and playback controls their display speed.</p>
      <p>The opening view includes 64 reproducible walks. In a batch, we sample just the exit points. A conformal map moves each sample from the center to your probe and preserves the Brownian exit law. The pane reuses those same draws at every point.</p>
      <p>The Wilson interval describes sampling uncertainty for the proportion of warm exits at a fixed probe and sample size.</p>
      <a href="https://mathworld.wolfram.com/PoissonIntegral.html">The Poisson integral for a disk</a>
    </details>
  </>;
}
