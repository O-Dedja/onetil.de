"use client";

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {formatValue} from '@/lib/presentation';
import {shortDate,observationDate,type ObservationSummary} from '@/lib/observations';
import {ObservationCard,ObservationSparkline,ObservationState} from './ObservationCard';
import styles from './DataExplorer.module.css';

const DEFAULTS={q:'',cadence:'all',theme:'all',sort:'recent',view:'list'};
const CADENCES=[['all','All series'],['hourly','Hourly'],['daily','Daily'],['monthly','Monthly'],['archive','Archive'],['collecting','Collecting']] as const;
const matchesCadence=(s:ObservationSummary,cadence:string)=>cadence==='all'||(cadence==='archive'?s.state==='archive':cadence==='collecting'?s.state==='collecting':s.frequency===cadence);

export function DataExplorer({series}:{series:ObservationSummary[]}) {
  const [filters,setFilters]=useState(DEFAULTS);
  const [initialized,setInitialized]=useState(false);
  const themes=useMemo(()=>[...new Set(series.map(s=>s.category))].sort(),[series]);
  useEffect(()=>{
    const read=()=>{
      const params=new URLSearchParams(location.search);
      const cadence=params.get('cadence')??'all',theme=params.get('theme')??'all';
      setFilters({q:params.get('q')??'',cadence:CADENCES.some(([key])=>key===cadence)?cadence:'all',theme:themes.includes(theme)?theme:'all',sort:params.get('sort')==='name'?'name':'recent',view:params.get('view')==='cards'?'cards':'list'});
      setInitialized(true);
    };
    read();addEventListener('popstate',read);return ()=>removeEventListener('popstate',read);
  },[themes]);
  useEffect(()=>{
    if (!initialized) return;
    const url=new URL(location.href);
    for (const key of Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[]) {
      if (filters[key]===DEFAULTS[key]) url.searchParams.delete(key);else url.searchParams.set(key,filters[key]);
    }
    if (url.href!==location.href) history.replaceState(history.state,'',url);
  },[filters,initialized]);
  const update=(key:keyof typeof DEFAULTS,value:string)=>setFilters(previous=>({...previous,[key]:value}));
  const filtered=useMemo(()=>{
    const query=filters.q.trim().toLowerCase();
    return series.filter(s=>matchesCadence(s,filters.cadence)&&(filters.theme==='all'||s.category===filters.theme)&&(!query||`${s.title} ${s.description} ${s.source} ${s.category} ${s.geography} ${s.units}`.toLowerCase().includes(query)))
      .sort((a,b)=>filters.sort==='name'?a.title.localeCompare(b.title):Number(a.state==='collecting')-Number(b.state==='collecting')||(b.lastObservation??'').localeCompare(a.lastObservation??'')||a.title.localeCompare(b.title));
  },[series,filters]);
  const active=filters.q!==''||filters.cadence!=='all'||filters.theme!=='all';
  const clearFilters=()=>setFilters(previous=>({...previous,q:'',cadence:'all',theme:'all'}));
  return <section aria-label="Browse observations">
    <fieldset className={styles.controls} disabled={!initialized} aria-label="Filter and display observations">
    <div className={styles.toolbar}>
      <div className={styles.search}><label htmlFor="series-search" className="visually-hidden">Search observations</label><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.4"/><path d="m12 12 5 5" stroke="currentColor" strokeWidth="1.4"/></svg><input id="series-search" type="search" placeholder="Search a series, place, or source…" value={filters.q} onChange={e=>update('q',e.target.value)}/></div>
      <div className={styles.select}><label htmlFor="series-theme" className="visually-hidden">Filter by theme</label><select id="series-theme" value={filters.theme} onChange={e=>update('theme',e.target.value)}><option value="all">All themes</option>{themes.map(theme=><option key={theme}>{theme}</option>)}</select></div>
      <div className={styles.select}><label htmlFor="series-sort" className="visually-hidden">Sort observations</label><select id="series-sort" value={filters.sort} onChange={e=>update('sort',e.target.value)}><option value="recent">Recent observations</option><option value="name">Alphabetical</option></select></div>
    </div>
    <div className={styles.filterRow}><div className={styles.pills} role="group" aria-label="Observation cadence">{CADENCES.map(([key,label])=>{
      const count=series.filter(s=>matchesCadence(s,key)).length;
      if (!count && filters.cadence!==key) return null;
      return <button key={key} type="button" aria-pressed={filters.cadence===key} onClick={()=>update('cadence',key)}>{label} <span>{count}</span></button>})}</div></div>
    </fieldset>
    <div className={styles.results}><p role="status" aria-live="polite">{active ? filtered.length+' of '+series.length : series.length} series</p>{active&&<button type="button" onClick={clearFilters}>Clear filters</button>}<div className={styles.view} role="group" aria-label="Display observations">{['list','cards'].map(view=><button key={view} type="button" disabled={!initialized} aria-pressed={filters.view===view} onClick={()=>update('view',view)}>{view==='list'?'List':'Cards'}</button>)}</div></div>
    {filtered.length===0?<div className={styles.empty}><h2>No observations match this search.</h2><p>Try another place, source or theme.</p></div>:filters.view==='cards'?<div className={styles.cards}>{filtered.map(s=><ObservationCard key={s.id} series={s} heading="h2"/>)}</div>:<>
      <div className={styles.columns} aria-hidden="true"><span>Series / source</span><span>Recent record</span><span>Latest reading</span><span>Last observed / status</span></div>
      <ul className={styles.list}>{filtered.map(s=><li key={s.id} data-series-id={s.id}>
        <Link href={s.href} prefetch={false} className={styles.row}>
          <div className={styles.identity}><div className={styles.eyebrow}><span>{s.category}</span><span>{s.frequency}</span>{s.kind==='comparison'&&s.forecastCount>0&&<span>{s.forecastCount} models</span>}</div><h2>{s.title}<span aria-hidden="true">→</span></h2><p>{s.source}</p></div>
          <div className={styles.chart}><ObservationSparkline series={s}/></div>
          <div className={styles.value}>{s.latest?<><strong>{formatValue(s.latest.value)}</strong><span>{s.units}</span></>:<><strong>—</strong><span>{s.observationCount} / {s.minimumHistory} {s.frequency==='hourly'?'hours':'days'}</span></>}</div>
          <div className={styles.dates}><time dateTime={s.lastObservation??undefined}>{s.lastObservation?observationDate(s.lastObservation,s.frequency):'Awaiting observations'}</time><ObservationState series={s}/><span className={styles.checked}>{s.checkedAt?`Checked ${shortDate(s.checkedAt)}`:'Awaiting source check'}</span></div>
          {s.state==='collecting'&&s.statusMessage&&<p className={styles.collectionNote}>{s.statusMessage}</p>}
        </Link>
      </li>)}</ul>
    </>}
  </section>;
}
