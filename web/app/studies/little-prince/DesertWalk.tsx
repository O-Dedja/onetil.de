"use client";

import { useEffect, useId, useState } from "react";
import { INITIAL_WALK, takeStep, type Walk } from "@/lib/random-walk";
import styles from "./page.module.css";

const WIDTH = 640;
const HEIGHT = 400;
const SPEEDS = [1, 5, 30];
const format = new Intl.NumberFormat("en-US");

function DesertMap({ walk }: { walk: Walk }) {
  const id = useId();
  const level = Math.ceil(Math.log2(Math.max(1, walk.extent / 4)));
  const unit = 40 / 2 ** level;
  const grid = Math.max(unit, 1.25);
  const [x, y] = walk.position;
  const atWell = x === 0 && y === 0;
  const halfWidth = WIDTH / 2;
  const halfHeight = HEIGHT / 2;
  const path = walk.trail.map(([px, py]) => `${px * unit},${-py * unit}`).join(" ");

  return (
    <svg className={styles.map} viewBox={`${-halfWidth} ${-halfHeight} ${WIDTH} ${HEIGHT}`}
      role="img" aria-labelledby={`${id}-title ${id}-description`}>
      <title id={`${id}-title`}>Desert map of the Little Prince’s walk</title>
      <desc id={`${id}-description`}>{`The well is at (0, 0). The Little Prince is at (${x}, ${y}) after ${format.format(walk.steps)} steps.`}</desc>
      <defs>
        <linearGradient id={`${id}-sand`} x1="8%" y1="0%" x2="84%" y2="100%">
          <stop offset="0%" className={styles.sandLight} />
          <stop offset="100%" className={styles.sandShade} />
        </linearGradient>
        <pattern id={`${id}-steps`} patternUnits="userSpaceOnUse" x={-grid / 2} y={-grid / 2}
          width={grid} height={grid}>
          <circle cx={grid / 2} cy={grid / 2} r={Math.min(1.1, grid / 9)} className={styles.stepDot} />
        </pattern>
      </defs>
      <rect x={-halfWidth} y={-halfHeight} width={WIDTH} height={HEIGHT} fill={`url(#${id}-sand)`} />
      <g aria-hidden="true">
        <path className={styles.duneLight} d="M-320-200H320v64C206-163 185-87 75-97c-103-9-123-74-237-55-51 9-102 33-158 23Z" />
        <path className={styles.duneShade} d="M-320 81c95-32 125-27 187-8C-56 97-63 140 30 158c102 19 170-62 290-22v64h-640Z" />
        <path className={styles.duneLight} d="M320-20c-46 25-79 23-130 11-33-8-56-9-78 14 73-14 119 65 208 14Z" />
        <path className={styles.duneLines} d="M-320-129c56 10 107-14 158-23 114-19 134 46 237 55 110 10 131-66 245-39
          M-320-118c62 9 113-14 157-20 111-15 127 44 231 54 102 10 145-62 252-40
          M-320-106c57 8 110-13 159-18 102-11 132 47 222 51
          M-320 81c95-32 125-27 187-8C-56 97-63 140 30 158c102 19 170-62 290-22
          M-320 96c85-29 127-25 180-5 77 29 71 63 164 81 102 20 190-50 296-23
          M-320 112c78-24 126-22 174-4 54 20 72 49 116 63
          M112 5c22-23 45-22 78-14 51 12 84 14 130-11
          M152 13c53-2 103 42 168 16" />
      </g>
      <rect x={-halfWidth} y={-halfHeight} width={WIDTH} height={HEIGHT}
        fill={`url(#${id}-steps)`} opacity={grid < 8 ? 0 : 1} />
      {walk.steps > 0 && <polyline className={styles.path} points={path} />}
      <g className={atWell ? styles.litWell : styles.well}>
        <circle r="10" />
        <ellipse cy="1" rx="5.5" ry="3.4" />
      </g>
      {atWell && walk.steps > 0 && <circle key={walk.steps} className={styles.returnFlash} r="10" />}
      <g transform={`translate(${x * unit} ${-y * unit})`}>
        <path className={styles.princeCoat} d="M0-13 5-4Q0-2-5-4Z" />
        <path className={styles.princeScarf} d="M-3-13c5 3 8-4 13-2" />
        <circle className={styles.princeHead} cy="-17" r="3.3" />
        <circle className={styles.princePosition} r="2.2" />
      </g>
      <g className={styles.compass} transform={`translate(${halfWidth - 29} ${-halfHeight + 36})`}>
        <text y="-11" textAnchor="middle">N</text>
        <path d="M0-5 3 2 0 0-3 2Z M0 0v7" />
      </g>
    </svg>
  );
}

function ReturnTimeline({ walk }: { walk: Walk }) {
  const { returns, returnSteps, steps } = walk;
  const latest = returnSteps.slice(-4);
  return (
    <section className={styles.timeline} aria-labelledby="return-timeline">
      <div className={styles.timelineHeader}>
        <h2 id="return-timeline">Return timeline</h2>
        <p>{returns ? `Return steps${returns > latest.length ? " (latest)" : ""} · ${latest.map(step => format.format(step)).join(", ")}`
          : "A mark appears each time the prince returns to the well."}</p>
      </div>
      <svg className={styles.timelinePlot} viewBox="0 0 1000 18" preserveAspectRatio="none" aria-hidden="true">
        <path d="M1 9H999" className={styles.timelineAxis} />
        {returnSteps.map(step => {
          const position = 1 + 998 * step / steps;
          return <line key={step} className={styles.returnMark} x1={position} y1="1" x2={position} y2="17" />;
        })}
      </svg>
      <div className={styles.timelineLabels}><span>Start</span><span>Step {format.format(steps)}</span></div>
    </section>
  );
}

export function DesertWalk() {
  const speedId = useId();
  const [walk, setWalk] = useState(INITIAL_WALK);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[1]);
  const lastReturn = walk.returnSteps.at(-1) ?? 0;
  const atWell = walk.position[0] === 0 && walk.position[1] === 0;
  const coordinates = `(${walk.position.join(", ")})`;
  const position = atWell ? "At the well." : `Position ${coordinates}.`;
  const returnCount = walk.returns === 1 ? "1 return" : `${walk.returns} returns`;
  const pausedStatus = `Step ${walk.steps}. ${returnCount}. ${position}`;
  const playingStatus = lastReturn ? `Return ${walk.returns} at step ${lastReturn}.` : "Walk playing.";

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const draw = Math.random();
      setWalk(current => takeStep(current, draw));
    }, 1000 / speed);
    return () => window.clearInterval(timer);
  }, [playing, speed]);

  function step() {
    setPlaying(false);
    const draw = Math.random();
    setWalk(current => takeStep(current, draw));
  }

  function reset() {
    setPlaying(false);
    setWalk(INITIAL_WALK);
  }

  return (
    <section className={styles.experiment} aria-label="Random walk experiment">
      <div className={styles.controls}>
        <button type="button" className={styles.play} onClick={() => setPlaying(value => !value)}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={step}>Step</button>
        <button type="button" onClick={reset}>Reset</button>
        <div className={styles.speed}>
          <label htmlFor={speedId}>Speed</label>
          <select id={speedId} value={speed} onChange={event => setSpeed(Number(event.target.value))}>
            {SPEEDS.map(rate => <option key={rate} value={rate}>{rate} {rate === 1 ? "step" : "steps"}/s</option>)}
          </select>
        </div>
      </div>
      <div className={styles.scene}>
        <figure className={styles.figure}>
          <DesertMap walk={walk} />
          <figcaption className={styles.legend}>
            <span><i className={styles.wellKey} /> The well</span>
            <span><i className={styles.princeKey} /> Little Prince</span>
            <span><i className={styles.pathKey} /> {walk.steps >= walk.trail.length ? "Recent path" : "Path"}</span>
          </figcaption>
        </figure>
        <div className={styles.ledger}>
          <dl className={styles.stats}>
            <div><dt>Steps taken</dt><dd>{format.format(walk.steps)}</dd></div>
            <div><dt>Returns</dt><dd className={styles.returnCount}>{format.format(walk.returns)}</dd></div>
            <div><dt>{lastReturn ? "Steps since last return" : "Steps since start"}</dt>
              <dd>{format.format(walk.steps - lastReturn)}</dd></div>
          </dl>
          <p className={styles.position}>{atWell ? "At the well" : "Position"} <span>{coordinates}</span></p>
          <p className="visually-hidden" role="status">{playing ? playingStatus : pausedStatus}</p>
          <ReturnTimeline walk={walk} />
        </div>
      </div>
    </section>
  );
}
