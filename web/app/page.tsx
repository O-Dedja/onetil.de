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
        <p className={styles.lead}>Public records, and <ConceptTerm id="forecast">forecasts</ConceptTerm> checked against what happened next.</p>
        <div className={styles.actions}><Link href="/data" className={styles.primary}>Explore the data <span aria-hidden="true">→</span></Link><Link href="/studies/forecast-comparison">Enter the forecast lab <span aria-hidden="true">→</span></Link></div>
      </div>
    </header>
    <section aria-labelledby="observations-heading" className={styles.observations}>
      <div className={styles.sectionHeading}><h2 id="observations-heading">Recent observations</h2><Link href="/data">All {series.length} series <span aria-hidden="true">→</span></Link></div>
      <div className={styles.grid}>{featured.map(s=><ObservationCard key={s.id} series={s}/>)}</div>
      <p className={styles.dateNote}>Dates mark observation, not release: see <ConceptTerm id="publication-lag">publication lag</ConceptTerm>.</p>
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
        <Link href="/studies/little-prince" className={styles.feature}><span className="eyebrow">Probability study</span><h2>The Little Prince and the Well</h2><p>Follow the Little Prince through the desert. How long before he comes back to the well?</p><span className={styles.featureLink}>Take a walk <span aria-hidden="true">→</span></span></Link>
        <a href="/studies/eclipse" className={styles.feature}><span className="eyebrow">Solar eclipse · Jena, 2015</span><h2>A shadow in daylight.</h2><p>Compare rooftop sunlight readings from the eclipse with two nearby days.</p><span className={styles.featureLink}>Explore the study <span aria-hidden="true">→</span></span></a>
        <Link href="/notes" className={styles.feature}><h2>Notes</h2><p>On measurement and inference.</p><span className={styles.featureLink}>Open notes <span aria-hidden="true">→</span></span></Link>
      </div>
    </section>
  </div>;
}
