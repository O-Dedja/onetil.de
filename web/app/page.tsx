import { ConceptTerm } from "@/components/ui/ConceptGuide";
import Link from 'next/link';
import observations from '@/.generated/observations.json';
import {ObservationCard} from '@/components/ui/ObservationCard';
import type {ObservationSummary} from '@/lib/observations';
import styles from './page.module.css';

export default function Home() {
  const series:ObservationSummary[]=observations;
  const featured=['lab-wikipedia','lab-san-francisco','lab-arctic-ice','lab-hong-kong','lab-bitcoin','lab-nyc-noise']
    .map(id=>series.find(s=>s.id===id)).filter((s):s is ObservationSummary=>!!s);
  const forecasts=series.filter(s=>s.kind==='comparison'&&s.forecastCount>0).length;
  return <div className={styles.wrap}>
    <header className={styles.hero}>
      <div>
        <p className="eyebrow">A public notebook of a changing world</p>
        <h1>A record of change.</h1>
        <p className={styles.lead}>Observe the world. <ConceptTerm id="forecast">Forecast</ConceptTerm> what comes next.<br className={styles.desktopBreak}/> Return to see what actually happened.</p>
        <p className={styles.intro}>From Arctic ice to a city’s daily rhythms: original measurements, open sources, and predictions held against the record.</p>
        <div className={styles.actions}><Link href="/data" className={styles.primary}>Explore the data <span aria-hidden="true">→</span></Link><Link href="/studies/forecast-comparison">Enter the forecast lab <span aria-hidden="true">→</span></Link></div>
      </div>
      <aside className={styles.marginNote} aria-label="How this notebook works">
        <p className="eyebrow">The working principle</p>
        <ol><li><span>01</span> Observe, with a source.</li><li><span>02</span> Predict, with uncertainty.</li><li><span>03</span> Check against what follows.</li></ol>
        <p>The record keeps growing.<br/>The forecasts stay accountable.</p>
      </aside>
    </header>
    <section aria-labelledby="observations-heading" className={styles.observations}>
      <div className={styles.sectionHeading}><div><p className="eyebrow">The observation register</p><h2 id="observations-heading">Different worlds. One record.</h2></div><Link href="/data">All {series.length} series <span aria-hidden="true">→</span></Link></div>
      <div className={styles.registerNote}><span>Recent observations · Solid lines show measured values</span><span>Hourly & daily records · Publication times vary</span></div>
      <div className={styles.grid}>{featured.map(s=><ObservationCard key={s.id} series={s}/>)}</div>
      <p className={styles.dateNote}>The date belongs to the observation. A source check can still return an older measurement because of <ConceptTerm id="publication-lag">publication lag</ConceptTerm>. Click a dotted term for its concept map.</p>
    </section>
    <section className={styles.explore} aria-label="Explore the notebook">
      <div className={styles.labs}>
      <div className={styles.feature}>
        <span className="eyebrow">Forecast laboratory · {forecasts} comparisons ready</span>
        <h2>Four models.<br/>The same unknown.</h2>
        <p>Compare <ConceptTerm id="chronos-2"/>, <ConceptTerm id="timesfm-2.5">TimesFM</ConceptTerm>, <ConceptTerm id="timestral">Timestral</ConceptTerm> and <ConceptTerm id="autoarima"/>. See what they predicted and how those predictions matched what happened.</p>
        <Link href="/studies/forecast-comparison" className={styles.featureLink}>Compare the forecasts <span aria-hidden="true">→</span></Link>
      </div>
        <Link href="/events" className={styles.feature}><span className="eyebrow">Event forecasts</span><h2>Before the release.</h2><p>What are the chances? Compare prices on the next U.S. economic release with the evidence from past releases.</p><span className={styles.featureLink}>Choose a question <span aria-hidden="true">→</span></span></Link>
      </div>
      <div className={styles.sideFeatures}>
        <Link href="/studies/stained-glass" className={styles.feature}><span className="eyebrow">Monte Carlo study</span><h2>The temperature of a window.</h2><p>Move a probe through stained glass. Estimate its temperature one random walk at a time.</p><span className={styles.featureLink}>Run the experiment <span aria-hidden="true">→</span></span></Link>
        <a href="/studies/eclipse" className={styles.feature}><span className="eyebrow">Field study / 001</span><h2>A shadow in daylight.</h2><p>A solar eclipse and a rooftop instrument. Explore what changed, and what a comparison can tell us.</p><span className={styles.featureLink}>Explore the study <span aria-hidden="true">→</span></span></a>
        <Link href="/notes" className={styles.feature}><span className="eyebrow">From the notebook</span><h2>Arguments worth examining.</h2><p>Essays on measurement, inference, and the categories we use to understand the world.</p><span className={styles.featureLink}>Read the notes <span aria-hidden="true">→</span></span></Link>
      </div>
    </section>
  </div>;
}
