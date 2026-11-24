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
        <h1>A record of change.</h1>
        <p className={styles.lead}>Follow Arctic sea ice, Wikipedia readership, and other public records. See what the models <ConceptTerm id="forecast">forecast</ConceptTerm>, then compare their predictions with later readings.</p>
        <div className={styles.actions}><Link href="/data" className={styles.primary}>Explore the data <span aria-hidden="true">→</span></Link><Link href="/studies/forecast-comparison">Enter the forecast lab <span aria-hidden="true">→</span></Link></div>
      </div>
    </header>
    <section aria-labelledby="observations-heading" className={styles.observations}>
      <div className={styles.sectionHeading}><h2 id="observations-heading">Recent observations</h2><Link href="/data">All {series.length} series <span aria-hidden="true">→</span></Link></div>
      <div className={styles.grid}>{featured.map(s=><ObservationCard key={s.id} series={s}/>)}</div>
      <p className={styles.dateNote}>Dates show when observations were made. Sources can report them later because of <ConceptTerm id="publication-lag">publication lag</ConceptTerm>. Select a dotted term to explore its meaning.</p>
    </section>
    <section className={styles.explore} aria-label="Explore the notebook">
      <div className={styles.feature}>
        <span className="eyebrow">Forecast laboratory · {forecasts} comparisons ready</span>
        <h2>How do the forecasts compare?</h2>
        <p>Compare <ConceptTerm id="chronos-2"/>, <ConceptTerm id="timesfm-2.5">TimesFM</ConceptTerm>, <ConceptTerm id="timestral">Timestral</ConceptTerm> and <ConceptTerm id="autoarima"/>. Revisit an earlier forecast to see which model came closest.</p>
        <Link href="/studies/forecast-comparison" className={styles.featureLink}>Compare the forecasts <span aria-hidden="true">→</span></Link>
      </div>
      <div className={styles.sideFeatures}>
        <Link href="/studies/aral-sea" className={styles.feature}><span className="eyebrow">Satellite study</span><h2>The shrinking Aral Sea.</h2><p>Move through decades of satellite imagery and follow the changing shoreline.</p><span className={styles.featureLink}>Explore the satellite record <span aria-hidden="true">→</span></span></Link>
        <Link href="/studies/stained-glass" className={styles.feature}><span className="eyebrow">Monte Carlo study</span><h2>The temperature of a window.</h2><p>Move a probe through stained glass. Estimate its temperature one random walk at a time.</p><span className={styles.featureLink}>Run the experiment <span aria-hidden="true">→</span></span></Link>
        <a href="/studies/eclipse" className={styles.feature}><span className="eyebrow">Solar eclipse · Jena, 2015</span><h2>A shadow in daylight.</h2><p>Compare rooftop sunlight readings from the eclipse with two nearby days.</p><span className={styles.featureLink}>Explore the study <span aria-hidden="true">→</span></span></a>
        <Link href="/notes" className={styles.feature}><span className="eyebrow">From the notebook</span><h2>Notes on measurement</h2><p>Essays on measurement, inference, and the categories we use to understand the world.</p><span className={styles.featureLink}>Read the notes <span aria-hidden="true">→</span></span></Link>
      </div>
    </section>
  </div>;
}
