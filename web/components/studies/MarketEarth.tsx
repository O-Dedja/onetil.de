'use client';

import { useMemo, useRef, type PointerEvent, type KeyboardEvent } from 'react';
import { geoOrthographic, geoPath, geoGraticule10, geoDistance } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import atlas from '@/lib/geography/countries-110m.json';
import { exchangeLocations, type Direction, type Market } from '@/lib/market-globe';
import css from '@/app/studies/market-globe/page.module.css';

const topology = atlas as unknown as Topology<{countries: GeometryCollection<{name: string}>}>;
const countries = feature(topology, topology.objects.countries).features;
const grid = geoGraticule10();
export type View = [number, number];
type Props = {
  markets: Market[]; states: Map<string, Direction>; selected: string; view: View;
  rotate: (v: View) => void; select: (id: string, name: string) => void;
};

export function MarketEarth({ markets, states, selected, view, rotate, select }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<{x: number; y: number; view: View; dragged: boolean; id: number} | null>(null);
  const shapes = useMemo(() => {
    const projection = geoOrthographic().translate([210, 210]).scale(201).rotate([-view[0], -view[1]]);
    const draw = geoPath(projection);
    return {
      grid: draw(grid) ?? '',
      countries: countries.map(c => ({id: String(c.id ?? c.properties.name), name: c.properties.name, d: draw(c)})).filter(c => c.d),
      pins: markets.filter(m => geoDistance(view, exchangeLocations[m.id]) < 1.53)
        .map(m => ({id: m.id, point: projection(exchangeLocations[m.id])!})),
    };
  }, [view, markets]);

  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !e.isPrimary) return;
    gesture.current = {x: e.clientX, y: e.clientY, view, dragged: false, id: e.pointerId};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.hypot(dx, dy) < 4 && !g.dragged) return;
    g.dragged = true;
    const factor = 145 / e.currentTarget.getBoundingClientRect().width;
    rotate([g.view[0] - dx * factor, g.view[1] + dy * factor]);
  }
  function end(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (g.dragged) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-country]');
    if (target && svg.current?.contains(target)) select(target.getAttribute('data-country')!, target.getAttribute('data-name')!);
  }
  function key(e: KeyboardEvent<SVGSVGElement>) {
    const keys: Record<string, View> = {ArrowLeft: [-18,0], ArrowRight:[18,0], ArrowUp:[0,12], ArrowDown:[0,-12]};
    const delta = keys[e.key];
    if (delta) { e.preventDefault(); rotate([view[0] + delta[0], view[1] + delta[1]]); }
  }
  return <svg ref={svg} viewBox="0 0 420 420" tabIndex={0} role="group" aria-label="World equity markets. Drag or use the arrow keys to rotate. Choose a market with the selector."
    className={css.earth} onPointerDown={start} onPointerMove={drag} onPointerUp={end}
    onPointerCancel={() => { gesture.current = null; }} onKeyDown={key}>
    <circle cx="210" cy="210" r="201" className={css.water}/>
    <path d={shapes.grid} className={css.graticule}/>
    {shapes.countries.map(c => <path key={c.id} d={c.d!} data-country={c.id} data-name={c.name}
      data-direction={states.get(c.id) ?? 'unavailable'} className={css.land}>
      <title>{`${c.name} · ${states.get(c.id) ?? 'no benchmark'}`}</title>
    </path>)}
    {shapes.pins.filter(pin => pin.id === selected).map(({id, point}) =>
      <g key={id} transform={`translate(${point[0]} ${point[1]})`} pointerEvents="none">
        <circle r="5" fill="var(--ink)" stroke="var(--paper)" strokeWidth="1.7"/>
      </g>)}
  </svg>;
}
