import { ConceptTerm } from "@/components/ui/ConceptGuide";
import observations from '@/.generated/observations.json';
import {DataExplorer} from '@/components/ui/DataExplorer';
import type {ObservationSummary} from '@/lib/observations';
import styles from './page.module.css';

export const metadata={title:'Data — the observation register',description:'Explore the living observation register: open sources, latest measured dates, historical records and forecasts across the physical and human world.'};

export default function DataIndex() {
  const series:ObservationSummary[]=observations;
  const collecting=series.filter(s=>s.state==='collecting').length;
  return <div className={styles.wrap}>
    <header className={styles.header}>
      <p className="eyebrow">The observation register</p>
      <h1>The world, in observations.</h1>
      <p className={styles.lede}>Open records of the physical and human world, with their sources, dates, and forecasts. Choose a <ConceptTerm id="time-series">time series</ConceptTerm> to explore.</p>
      <dl className={styles.facts}><div><dt>Series</dt><dd>{series.length}</dd></div><div><dt>Daily records</dt><dd>{series.filter(s=>s.frequency==='daily').length}</dd></div><div><dt>Hourly records</dt><dd>{series.filter(s=>s.frequency==='hourly').length}</dd></div>{collecting>0&&<div><dt>Collecting history</dt><dd>{collecting}</dd></div>}<div><dt>Source checks</dt><dd>Hourly / 6-hourly</dd></div></dl>
    </header>
    <DataExplorer series={series}/>
    <aside className={styles.policy}><h2>A date is part of the evidence.</h2><p>Observation dates and source checks are different. Each record has its own <ConceptTerm id="publication-lag"/>. If a source is delayed, the last verified record stays visible. Incomplete histories wait for real observations.</p></aside>
  </div>;
}
