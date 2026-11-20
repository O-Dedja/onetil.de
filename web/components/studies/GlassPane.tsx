'use client';

import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { DIRECTIONS, EDGES, edgeAngles, warmArcs, warmExitTotal, radial, type Point } from '@/lib/stained-glass';
import styles from '@/app/studies/stained-glass/glass.module.css';

const SIZE = 128;
const PALETTE = [[28, 81, 113], [70, 139, 153], [160, 199, 177], [238, 213, 154], [230, 154, 88], [182, 78, 52]];
const xy = (p: Point) => `${(p.x * 100).toFixed(4)} ${(p.y * 100).toFixed(4)}`;

function arc(i: number) {
  const a = EDGES[i], b = EDGES[(i + 1) % 8];
  return `M ${xy(a)} A 100 100 0 0 1 ${xy(b)}`;
}

function tracery() {
  // Eight pointed petals, drawn as decorative leadwork over the temperature field.
  return DIRECTIONS.map((_, i) => {
    const a = (i - 2) * Math.PI / 4;
    const tip = radial(a, .92);
    const left = radial(a - .56, .53), right = radial(a + .56, .53);
    return `M 0 0 Q ${xy(left)} ${xy(tip)} Q ${xy(right)} 0 0 Z`;
  }).join(' ');
}
const LEAD = tracery();

function makeGrid() {
  const positions = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const p = { x: (2 * x + 1) / SIZE - 1, y: (2 * y + 1) / SIZE - 1 };
      if (Math.hypot(p.x, p.y) < 1) positions.push({ index: (y * SIZE + x) * 4, edges: edgeAngles(p) });
    }
  }
  return positions;
}

function HeatField({ angles, frame }: { angles: number[]; frame: boolean[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const grid = useRef<ReturnType<typeof makeGrid> | null>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    grid.current ??= makeGrid();
    const img = ctx.createImageData(SIZE, SIZE);
    const warm = warmArcs(frame);
    for (const { index, edges } of grid.current) {
      const hits = warmExitTotal(edges, warm, angles);
      const t = hits / angles.length * (PALETTE.length - 1);
      const stop = Math.min(Math.floor(t), PALETTE.length - 2);
      for (let k = 0; k < 3; k++) img.data[index + k] = PALETTE[stop][k] + (t - stop) * (PALETTE[stop + 1][k] - PALETTE[stop][k]);
      img.data[index + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [angles, frame]);
  return <canvas ref={canvas} width={SIZE} height={SIZE} className={styles.field} aria-hidden="true" />;
}

type Props = {
  angles: number[]; frame: boolean[]; probe: Point; path: Point[]; traceId: number;
  setProbe: (p: Point) => void; flip: (index: number) => void;
};

export function GlassPane({ angles, frame, probe, path, traceId, setProbe, flip }: Props) {
  const coords = path.map(xy).join(' ');
  const end = path[path.length - 1];
  function move(event: MouseEvent<SVGCircleElement>) {
    const svg = event.currentTarget.ownerSVGElement!;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    setProbe({ x: p.x / 100, y: p.y / 100 });
  }
  function key(event: KeyboardEvent<SVGCircleElement>) {
    const step = .04;
    const moves: Record<string, Point> = {
      ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step },
      ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 },
    };
    if (event.key === 'Home') { event.preventDefault(); setProbe({ x: 0, y: 0 }); }
    const delta = moves[event.key];
    if (delta) { event.preventDefault(); setProbe({ x: probe.x + delta.x, y: probe.y + delta.y }); }
  }
  return <div className={styles.stage}>
    <div className={styles.window}>
      <HeatField angles={angles} frame={frame}/>
      <svg viewBox="-112 -112 224 224" className={styles.drawing} aria-label="Interactive temperature map">
        <g fill="none" stroke="#213d44" pointerEvents="none">
          <circle r="101" strokeWidth="9" />
          <path d={LEAD} strokeWidth=".62" opacity=".68" />
          <circle r="64" strokeWidth=".45" opacity=".6" />
          <circle r="20" strokeWidth=".65" opacity=".8" />
          <circle r="96" strokeWidth="1.25" />
        </g>
        {DIRECTIONS.map((name, i) => <g key={name} role="button" tabIndex={0} aria-label={`${name} frame, ${frame[i] ? 40 : 0} °C`}
          aria-pressed={frame[i]} className={styles.arc} onClick={() => flip(i)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(i); } }}>
          <title>{`${name} · ${frame[i] ? 40 : 0} °C · switch temperature`}</title>
          <path d={arc(i)} fill="none" stroke="transparent" strokeWidth="23" />
          <path d={arc(i)} fill="none" stroke={frame[i] ? '#c76b45' : '#397890'} strokeWidth="7" strokeDasharray="77.5 1.04" />
        </g>)}
        <g pointerEvents="none">
          <polyline key={`shadow-${traceId}`} points={coords} fill="none" stroke="#183642" strokeWidth="2" strokeLinejoin="round" />
          <polyline key={traceId} points={coords} pathLength="1" fill="none" stroke="#fffbee" strokeWidth="1.1" strokeLinejoin="round" className={traceId ? styles.trace : undefined} />
          <circle cx={end.x * 100} cy={end.y * 100} r="2" fill="#fffbee" stroke="#193541" strokeWidth=".8" />
          <circle cx={probe.x * 100} cy={probe.y * 100} r="3" fill="#193541" stroke="#fffbee" strokeWidth="1.3" />
        </g>
        <circle r="96" fill="transparent" className={styles.target} tabIndex={0} role="group" aria-label="Temperature probe"
          aria-describedby="probe-help" onClick={move} onKeyDown={key} />
      </svg>
    </div>
  </div>;
}
