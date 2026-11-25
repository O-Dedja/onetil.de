"use client";

import { useEffect, useId, useState } from "react";
import { INITIAL_WALK, takeStep, type Walk } from "@/lib/paper-city";
import styles from "./page.module.css";

const WIDTH = 640;
const HEIGHT = 400;
const SPEEDS = [1, 5, 30];
const format = new Intl.NumberFormat("en-US");

function CityMap({ walk }: { walk: Walk }) {
  const id = useId();
  const level = Math.ceil(Math.log2(Math.max(1, walk.extent / 4)));
  const unit = 40 / 2 ** level;
  const grid = Math.max(unit, 1.25);
  const [x, y] = walk.position;
  const atSquare = x === 0 && y === 0;
  const halfWidth = WIDTH / 2;
  const halfHeight = HEIGHT / 2;
  const block = grid * 2;
  const path = walk.trail.map(([px, py]) => `${px * unit},${-py * unit}`).join(" ");

  return (
    <svg className={styles.map} viewBox={`${-halfWidth} ${-halfHeight} ${WIDTH} ${HEIGHT}`}
      role="img" aria-labelledby={`${id}-title ${id}-description`}>
      <title id={`${id}-title`}>Street map of The Paper City</title>
      <desc id={`${id}-description`}>{`The square is at (0, 0). The walker is at (${x}, ${y}) after ${format.format(walk.steps)} steps.`}</desc>
      <defs>
        <pattern id={`${id}-streets`} patternUnits="userSpaceOnUse" width={block} height={block}
          viewBox="0 0 80 80">
          {grid >= 10 && <path className={styles.parcels} d="M5 5h30v30H5z M45 5h30v30H45z M5 45h30v30H5z M45 45h30v30H45z" />}
          {grid >= 20 && <path className={styles.roofs}
            d="M9 9h10v21H9z M22 9h9v9h-9z M22 22h9v8h-9z
               M49 9h22v8H49z M49 21h9v10h-9z M62 21h9v10h-9z
               M9 49h22v12H9z M9 65h9v6H9z M22 65h9v6h-9z
               M49 49h10v22H49z M63 49h8v12h-8z M63 65h8v6h-8z" />}
          <path className={styles.streetLines} d="M0 0H80 M0 0V80 M0 40H80 M40 0V80" />
        </pattern>
        <radialGradient id={`${id}-paper`}>
          <stop offset="0%" className={styles.paperCenter} />
          <stop offset="100%" className={styles.paperEdge} />
        </radialGradient>
      </defs>
      <rect x={-halfWidth} y={-halfHeight} width={WIDTH} height={HEIGHT} fill={`url(#${id}-paper)`} />
      <rect x={-halfWidth} y={-halfHeight} width={WIDTH} height={HEIGHT} fill={`url(#${id}-streets)`} />
      <path className={styles.avenues} d={`M${-halfWidth} 0H${halfWidth} M0 ${-halfHeight}V${halfHeight}`} />
      <rect className={atSquare ? styles.litSquare : styles.square} x="-10" y="-10" width="20" height="20" rx="2" />
      {atSquare && walk.steps > 0 && <rect key={walk.steps} className={styles.returnFlash}
        x="-10" y="-10" width="20" height="20" rx="2" />}
      {walk.steps > 0 && <polyline className={styles.path} points={path} />}
      <circle className={styles.walker} cx={x * unit} cy={-y * unit} r="5" />
      <text className={styles.mapLabel} x={halfWidth - 27} y={-halfHeight + 30} textAnchor="end">N ↑</text>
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
          : "A mark appears each time you reach the square."}</p>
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

export function CityWalk() {
  const speedId = useId();
  const [walk, setWalk] = useState(INITIAL_WALK);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[1]);
  const lastReturn = walk.returnSteps.at(-1) ?? 0;
  const atSquare = walk.position[0] === 0 && walk.position[1] === 0;
  const coordinates = `(${walk.position.join(", ")})`;
  const position = atSquare ? "At the square." : `Position ${coordinates}.`;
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
          <CityMap walk={walk} />
          <figcaption className={styles.legend}>
            <span><i className={styles.squareKey} /> Starting square</span>
            <span><i className={styles.walkerKey} /> Walker</span>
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
          <p className={styles.position}>{atSquare ? "At the square" : "Position"} <span>{coordinates}</span></p>
          <p className="visually-hidden" role="status">{playing ? playingStatus : pausedStatus}</p>
          <ReturnTimeline walk={walk} />
        </div>
      </div>
    </section>
  );
}
