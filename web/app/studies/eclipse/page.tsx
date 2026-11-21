import { ConceptTerm } from "@/components/ui/ConceptGuide";
import type {Metadata} from 'next';
import {EclipseExplorer} from '@/components/studies/EclipseExplorer';
import study from '@/public/studies/eclipse.json';
import styles from './page.module.css';

const SOURCE=`https://github.com/crlsierra/Eclipse2015/blob/${study.sourceRevision}`;
export const metadata:Metadata={title:'A shadow in daylight · Eclipse study',description:'Measured sunlight during the 2015 eclipse at Jena. One interactive comparison, its estimated shortfall, and the assumptions behind it.',alternates:{canonical:'/studies/eclipse'}};

export default function EclipsePage() {
  return <div className={styles.wrap}>
    <header className={styles.hero}>
      <p className="eyebrow">Historical study / 001 · Jena · 20 March 2015</p>
      <h1>A shadow in daylight.</h1>
      <p>A rooftop instrument records the eclipse. Compare the measured sunlight with nearby days, and see how the estimated shortfall changes.</p>
      <span><ConceptTerm id="solar-irradiance">Incoming solar radiation</ConceptTerm> · W/m² · Ten-minute readings</span>
    </header>
    <EclipseExplorer study={study}/>
    <details className={styles.sources}>
      <summary>Source, method &amp; limits</summary>
      <div className={styles.sourceBody}>
        <p>Measurements from the rooftop station at the Max Planck Institute for Biogeochemistry, Jena, published by Carlos A. Sierra in 2015. The three displayed days each contain 144 original readings, without smoothing or invented observations.</p>
        <p>The reference uses 18 and/or 19 March. An optional scale fit uses only 07:30–08:50 and 12:10–13:30; the 09:00–12:00 target window is excluded. The energy difference uses trapezoidal integration, retaining positive and negative differences. Using surrounding hours makes this a retrospective comparison, not a forecast.</p>
        <p>Nearby days provide a <ConceptTerm id="counterfactual">counterfactual estimate</ConceptTerm> with uncertainty from changing weather. The result is conditional on the chosen comparison, not an isolated weather-adjusted eclipse effect or a measurement of electricity generation. A no-eclipse check is available under More comparison options. The station clock’s time zone and averaging convention were not independently verified.</p>
        <ul><li><a href={study.sourceUrl}>Original measurements</a></li><li><a href={`${SOURCE}/Eclipse2015.Rmd`}>Sierra’s original analysis</a></li><li><a href="/studies/eclipse.json" download="jena-eclipse-observations.json">Saved observations &amp; settings · JSON</a></li><li><a href={`${SOURCE}/README.md`}>Attribution &amp; reuse</a> — no standard repository licence is specified.</li></ul>
        <p className={styles.hash}>Source SHA-256: <code>{study.sourceSha256}</code></p>
      </div>
    </details>
    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Document navigation resets scroll reliably in the Workers router. */}
    <div className={styles.back}><a href="/data">← All observations</a><a href="/studies/forecast-comparison">Forecast laboratory →</a></div>
  </div>;
}
