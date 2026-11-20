'use client';

import { useEffect, useMemo, useState } from 'react';
import { MarketEarth, type View } from './MarketEarth';
import { direction, exchangeLocations, movement, percent, prettyDate, indexPoints, type Market, type MarketSnapshot } from '@/lib/market-globe';
import css from '@/app/studies/market-globe/page.module.css';

const initialView: View = [18, 28];
const directionText = {up: 'Up', down: 'Down', flat: 'Flat', unavailable: 'No current reading'};
const utcTime = (date: string) => date.slice(11,16) + ' UTC';

function MarketDetail({ market, clock }: {market: Market; clock: string}) {
  const move = movement(market);
  if (!move) return <p>A completed pair of closes is unavailable for this benchmark.</p>;
  const state = direction(market, clock);
  const values = market.history.map(d => d.value);
  const low = Math.min(...values), high = Math.max(...values);
  const points = values.map((v, i) => `${(2 + i * 316 / (values.length - 1)).toFixed(2)},${(high === low ? 26 : 48 - 44 * (v - low) / (high - low)).toFixed(2)}`).join(' ');
  const news = market.news.filter(h => Date.parse(clock) - Date.parse(h.date) <= 5 * 86400000);
  return <>
    <div className={css.change} data-direction={state}>{percent(move.percent)}</div>
    <p className={css.asof}>{state === 'unavailable' ? 'Last available move' : 'Close to close'} · {prettyDate(move.latest.date)}</p>
    <figure className={css.trend}>
      <svg viewBox="0 0 320 52" preserveAspectRatio="none" role="img" aria-label={`${market.benchmark}, last ${values.length} closing levels`}>
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
      </svg>
      <figcaption><span>{prettyDate(market.history[0].date)}</span><span>{values.length} closes</span></figcaption>
    </figure>
    <dl className={css.pair}>
      {[move.latest, move.previous].map(d => <div key={d.date}><dt>{prettyDate(d.date)}</dt><dd>{indexPoints.format(d.value)} <small>pts</small></dd></div>)}
    </dl>
    <a className={css.source} href={market.source}>Benchmark history</a>
    {news.length > 0 && <section className={css.news} aria-label="Related coverage">
      <h3>Related coverage</h3>
      {news.map(h => <article key={h.url}><a href={h.url}>{h.title}</a><p>{h.publisher} · {prettyDate(h.date)}</p></article>)}
    </section>}
  </>;
}

export function MarketGlobe({ initial }: {initial: MarketSnapshot}) {
  const [data, setData] = useState(initial);
  const [clock, setClock] = useState(initial.checked);
  const [selected, setSelected] = useState({ id: '276', name: 'Germany' });
  const [view, setView] = useState<View>(initialView);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      setClock(new Date().toISOString());
      try {
        const response = await fetch('/studies/market-closes.json', {cache:'no-store', signal:controller.signal});
        if (!response.ok) return;
        const next: MarketSnapshot = await response.json();
        if (Array.isArray(next.markets) && !controller.signal.aborted) {
          setData(current => next.checked > current.checked ? next : current);
        }
      } catch { /* Keep the published snapshot available offline. */ }
    }
    void refresh();
    const timer = setInterval(refresh, 600000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); controller.abort(); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const states = useMemo(() => new Map(data.markets.map(m => [m.id, direction(m, clock)])), [data, clock]);
  const markets = useMemo(() => [...data.markets].sort((a,b) => a.name.localeCompare(b.name, 'en')), [data]);
  const active = markets.find(m => m.id === selected.id);

  function rotate(v: View) {
    setView([((v[0] + 540) % 360) - 180, Math.max(-80, Math.min(80, v[1]))]);
  }
  function choose(id: string) {
    const m = markets.find(row => row.id === id);
    if (!m) return;
    setSelected({id, name: m.name});
    rotate(exchangeLocations[id]);
  }
  return <>
    <div className={css.explorer}>
      <figure className={css.map}>
        <MarketEarth markets={markets} states={states} view={view} selected={selected.id} rotate={rotate}
          select={(id,name) => setSelected({id, name})}/>
        <figcaption className={css.legend}>{(['up','down','flat','unavailable'] as const).map(state =>
          <span key={state}><i data-direction={state}/>{directionText[state]}</span>)}</figcaption>
        <div className={css.globeControls}>
          <span>Drag to rotate · Select a country</span>
          <button aria-label="Rotate globe west" onClick={() => rotate([view[0]-35,view[1]])}>←</button>
          <button aria-label="Rotate globe east" onClick={() => rotate([view[0]+35,view[1]])}>→</button>
        </div>
      </figure>
      <section className={css.detail} aria-label="Selected market">
        <label htmlFor="market-choice" className="eyebrow">Market</label>
        <select id="market-choice" value={active?.id ?? ''} onChange={e => choose(e.target.value)}>
          {!active && <option value="">{selected.name}</option>}
          {markets.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        {active ? <><h2>{active.benchmark}</h2><MarketDetail market={active} clock={clock}/></> :
          <p className={css.empty}>This study currently tracks {markets.length} benchmarks. No benchmark is tracked for {selected.name}.</p>}
      </section>
    </div>
    <p className={css.checked}>Last source check {prettyDate(data.checked)} at {utcTime(data.checked)} · Scheduled every two hours</p>
    <details className={css.disclosure}>
      <summary>All markets and closing dates</summary>
      <div className={css.scroll}><table><caption className={css.tableCaption}>Local trading sessions · Index points</caption>
        <thead><tr><th>Market / benchmark</th><th>Close</th><th>Move</th><th>Session</th></tr></thead>
        <tbody>{markets.map(m => {
          const move = movement(m);
          return <tr key={m.id}><th scope="row"><button onClick={() => {
            choose(m.id); document.getElementById('market-choice')?.focus();
          }}>{m.name}</button><small>{m.benchmark}</small></th><td>{move ? indexPoints.format(move.latest.value) : '—'}</td>
            <td>{move ? percent(move.percent) : '—'}{states.get(m.id) === 'unavailable' && <small>Last available</small>}</td>
            <td>{move ? prettyDate(move.latest.date) : '—'}</td></tr>;
        })}</tbody>
      </table></div>
    </details>
  </>;
}
