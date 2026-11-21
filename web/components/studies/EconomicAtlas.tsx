'use client';

import { useState, useEffect, useMemo } from 'react';
import { AtlasMap } from './AtlasMap';
import { indicators, keys, formatValue, periodLabel, periodsFor, priorPeriod, type Atlas, type Key, type Series } from '@/lib/economic-atlas';
import css from '@/app/studies/economic-atlas/page.module.css';

function History({row,peer,period,name,peerName}:{row:Series; peer:Series; period:string; name:string; peerName:string}) {
  const dates = [...new Set([...Object.keys(row), ...Object.keys(peer)])].filter(p=>p<=period).sort();
  if (!dates.length) return <p>No observations through this period.</p>;
  const values = dates.flatMap(p=>[row[p], peer[p]]).filter((n): n is number=>n!==undefined);
  const low = Math.min(...values), high = Math.max(...values);
  const serial = (p:string)=>Number(p.slice(0,4))*12 + Number(p.slice(5)||1);
  const start = serial(dates[0]), end = serial(period);
  const x = (p:string)=>44+372*(serial(p)-start)/Math.max(1,end-start);
  const y = (v:number)=>low===high ? 56 : 96-80*(v-low)/(high-low);
  function line(s:Series) {
    return dates.filter(p=>s[p]!==undefined).map(p=>(s[priorPeriod(p)]===undefined || p===dates[0]?'M':'L')+
      x(p).toFixed(2)+' '+y(s[p]).toFixed(2)).join(' ');
  }
  return <figure className={css.history}>
    <svg viewBox="0 0 432 130" role="img" aria-label={`History through ${periodLabel(period)} for ${name}${peerName?' and '+peerName:''}, in percent.`}>
      {[...new Set([low,high])].map(v=><g key={v}><line x1="42" x2="417" y1={y(v)} y2={y(v)}/><text x="38" y={y(v)+3} textAnchor="end">{formatValue(v)}</text></g>)}
      {low<0&&high>0 && <line x1="42" x2="417" y1={y(0)} y2={y(0)} strokeDasharray="3 3"/>}
      {[row,peer].map((s,i)=><g key={i} className={i?css.peerLine:css.mainLine}>
        <path d={line(s)} fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray={i?'5 3':undefined}/>
        {dates.filter(p=>s[p]!==undefined && (p===period || s[priorPeriod(p)]===undefined)).map(p=>
          <circle key={p} cx={x(p)} cy={y(s[p])} r="2.2" fill="currentColor"/>)}
      </g>)}
      <text x="44" y="119">{periodLabel(dates[0])}</text><text x="417" y="119" textAnchor="end">{periodLabel(period)}</text>
    </svg>
    <figcaption><span>━ {name}</span>{peerName && <span>┄ {peerName}</span>}</figcaption>
  </figure>;
}

function Explorer({data}:{data:Atlas}) {
  const available = keys.filter(k=>data.indicators[k]);
  const [indicator,setIndicator] = useState<Key>(available[0]);
  const [economy,setEconomy] = useState('DE');
  const [compare,setCompare] = useState('');
  const [chosenPeriod,setPeriod] = useState('');
  const release = data.indicators[indicator]!;
  const meta = indicators[indicator];
  const {periods, latest} = useMemo(()=>periodsFor(release),[release]);
  const period = periods.includes(chosenPeriod) ? chosenPeriod : latest;
  const rows = data.economies.map(e=>({...e,value:release.series[e.id]?.[period]}));
  const country = rows.find(e=>e.id===economy)!;
  const other = rows.find(e=>e.id===compare && e.id!==economy);
  const series = release.series[economy] ?? {};
  const previous = series[priorPeriod(period)];
  const value = country.value;
  const count = rows.filter(e=>e.value!==undefined).length;
  const options = rows.map(e=><option key={e.id} value={e.id}>{e.name}</option>);
  const newest = Object.keys(series).sort().at(-1);
  function selectIndicator(k:Key) { setIndicator(k); setPeriod(''); }
  return <>
    <nav className={css.tabs} aria-label="Economic indicator">{available.map(k=>
      <button type="button" key={k} aria-pressed={k===indicator} onClick={()=>selectIndicator(k)}>{indicators[k].label}</button>)}</nav>
    <div className={css.controls}>
      <div><h2>{meta.measure}</h2><p>{meta.definition}</p></div>
      <label>Observation period<select value={period} onChange={e=>setPeriod(e.target.value)}>
        {periods.map(p=><option key={p} value={p}>{periodLabel(p)}</option>)}</select></label>
    </div>
    <div className={css.layout}>
      <div className={css.geography}>
        <AtlasMap economies={data.economies} series={release.series} breaks={meta.breaks} period={period} selected={economy} choose={setEconomy}/>
        <p className={css.coverage}>{count} of {rows.length} economies reporting · {periodLabel(period)}</p>
      </div>
      <section className={css.detail} aria-label="Economy detail">
        <label>Economy<select value={economy} onChange={e=>setEconomy(e.target.value)}>{options}</select></label>
        <div className={css.reading} data-testid="macro-value">{value===undefined?'—':formatValue(value)+'%'}</div>
        <p className={css.unit}>{value===undefined?'No reading':meta.unit} · {periodLabel(period)}</p>
        {value!==undefined && previous!==undefined && <p className={css.change}>{value>previous?'+':''}{formatValue(value-previous)} percentage points from {periodLabel(priorPeriod(period))}</p>}
        {newest && newest>period && <button className={css.jump} onClick={()=>setPeriod(newest)}>Latest for {country.name} · {periodLabel(newest)}</button>}
        <History row={series} peer={other ? release.series[other.id] ?? {} : {}} period={period} name={country.name} peerName={other?.name ?? ''}/>
        <label>Compare with<select value={other?.id ?? ''} onChange={e=>setCompare(e.target.value)}><option value="">No comparison</option>{options.filter(o=>o.key!==economy)}</select></label>
        {other && <p className={css.comparison}>{other.name} · {other.value===undefined?'No reading':formatValue(other.value)+'%'} · {periodLabel(period)}</p>}
      </section>
    </div>
    <div className={css.foot}><a href={meta.url}>{meta.source}</a><span>{meta.cadence} observations · {release.retained?'Last successful retrieval':'Source checked'} {release.checked.slice(0,10)}</span></div>
    <details><summary>All economies · {periodLabel(period)}</summary><table>
      <thead><tr><th>Economy</th><th>{meta.measure}</th><th>Previous {meta.cadence==='Annual'?'year':'month'}</th></tr></thead>
      <tbody>{[...rows].sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)).map(e=>{
        const prev=release.series[e.id]?.[priorPeriod(period)];
        return <tr key={e.id}><th scope="row">{e.name}</th><td>{e.value===undefined?'—':formatValue(e.value)+'%'}</td><td>{prev===undefined?'—':formatValue(prev)+'%'}</td></tr>;
      })}</tbody></table></details>
  </>;
}

export function EconomicAtlas() {
  const [data,setData] = useState<Atlas|null>(null);
  const [error,setError] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/studies/economic-indicators.json',{signal:controller.signal,cache:'no-cache'});
        if (!res.ok) throw new Error('Snapshot unavailable');
        const next:Atlas = await res.json();
        if (!next.economies?.length || !keys.some(k=>next.indicators?.[k])) throw new Error('No observations');
        if (!controller.signal.aborted) { setData(next); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
    }
    void load();
    return ()=>controller.abort();
  },[attempt]);
  if (!data) return <p role="status">{error?<>The published observations could not be loaded. <button onClick={()=>{setError(false);retry(v=>v+1);}}>Retry</button></>:'Loading the published observations…'}</p>;
  return <Explorer data={data}/>;
}
