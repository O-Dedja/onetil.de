import { ConceptTerm } from "@/components/ui/ConceptGuide";
import observations from '@/.generated/observations.json';
import {DataExplorer} from '@/components/ui/DataExplorer';
import type {ObservationSummary} from '@/lib/observations';
import styles from './page.module.css';

export const metadata={title:'Data — the observation register',description:'Explore the living observation register: open sources, latest measured dates, historical records and forecasts across the physical and human world.'};

export default function DataIndex() {
  const series:ObservationSummary[]=observations;
  return <div className={styles.wrap}>
    <header className={styles.header}>
      <h1>Observation register</h1>
      <p className={styles.lede}>Choose a <ConceptTerm id="time-series">time series</ConceptTerm> to see its history, source, and latest reading.</p>
    </header>
    <DataExplorer series={series}/>
    <aside className={styles.policy}><h2>Reading the dates</h2><p>“Last observed” dates the measurement. “Checked” tells you when we last looked for an update. If there is a <ConceptTerm id="publication-lag"/>, the latest verified reading stays visible.</p></aside>
  </div>;
}
