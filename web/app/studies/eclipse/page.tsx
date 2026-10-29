import type { Metadata } from "next";
import { EclipseExplorer } from "@/components/studies/EclipseExplorer";
import study from "@/public/studies/eclipse.json";
import styles from "./page.module.css";

const SOURCE = `https://github.com/crlsierra/Eclipse2015/blob/${study.sourceRevision}`;

export const metadata: Metadata = {
  title: "A shadow in daylight · Eclipse study",
  description: "The 20 March 2015 eclipse, recorded at Jena. Explore measured sunlight, comparison days, and the assumptions behind an estimated energy shortfall.",
  alternates: { canonical: "/studies/eclipse" },
};

export default function EclipsePage() {
  return (
    <div className={styles.wrap}>
      <header className={styles.hero}>
        <div className={styles.kicker}><p className="eyebrow">Studies / 001</p><span>Jena, Germany · 20 March 2015</span></div>
        <h1>A shadow in daylight.</h1>
        <p className={styles.lead}>The Moon crosses the Sun. A rooftop instrument records what reaches the ground.</p>
        <p className={styles.introduction}>For a few hours, the familiar rise of morning sunlight is interrupted. Three days of measurements let us ask a small causal question: how much solar energy was missing, and how much does the answer depend on what we compare it with?</p>
        <div className={styles.facts}>
          <span>One station</span><span>Ten-minute observations</span><span>A comparison you can question</span>
        </div>
      </header>

      <EclipseExplorer study={study} />

      <section id="method" className={styles.method} aria-labelledby="method-heading">
        <div className={styles.sectionIntro}>
          <p className="eyebrow">From observation to explanation</p>
          <h2 id="method-heading">The event is known.<br />Its size needs a comparison.</h2>
        </div>
        <div className={styles.methodGrid}>
          <div><span className={styles.step}>01 / The cause</span><h3>A passing shadow</h3><p>The eclipse is an external interruption: its timing is set by the motion of the Moon, not by the weather at the station. Blocking part of the solar disc reduces incoming sunlight. The instrument records a pronounced dip and recovery.</p></div>
          <div><span className={styles.step}>02 / The alternative</span><h3>A day without the eclipse</h3><p>We cannot observe the same place, at the same moment, both with and without the Moon in the way. Instead, 18 and 19 March supply comparison curves. An optional scale adjustment uses only hours outside the 09:00–12:00 analysis window.</p></div>
          <div><span className={styles.step}>03 / The assumption</span><h3>Weather still matters</h3><p>The comparison assumes the surrounding hours and nearby days describe what sunlight would otherwise have done. Clouds and atmospheric changes can violate that assumption. The calculated shortfall is conditional on the comparison, not a precisely isolated eclipse effect.</p></div>
        </div>
        <div className={styles.placebo}>
          <h3>Try a day when nothing eclipsed the Sun.</h3>
          <p>Choose <strong>19 March · no eclipse</strong> above. The same procedure still produces a difference. That is a useful reminder: a gap between two curves is not, on its own, evidence of a causal effect. One placebo day is a diagnostic, not a statistical significance test.</p>
          <a href="#explorer-title">Return to the experiment ↑</a>
        </div>
      </section>

      <section className={styles.sources} aria-labelledby="sources-heading">
        <div className={styles.sectionIntro}>
          <p className="eyebrow">The record behind the page</p>
          <h2 id="sources-heading">Sources &amp; working</h2>
        </div>
        <div className={styles.sourceBody}>
          <p>The measurements come from the rooftop weather station at the <strong>Max Planck Institute for Biogeochemistry, Beutenberg, Jena</strong>. Carlos A. Sierra published the data and an analysis of this eclipse in March 2015. This study credits and revisits that record; it does not claim a new discovery.</p>
          <ol className={styles.sourceList}>
            <li><a href={study.sourceUrl}>Original measurements · mpi_roof.csv ↗</a><span>Incoming shortwave radiation, W/m². We retain all 144 readings on each of 18, 19 and 20 March, with no smoothing, invented observations or timezone conversion.</span></li>
            <li><a href={`${SOURCE}/Eclipse2015.Rmd`}>Sierra&apos;s original analysis · 21 March 2015 ↗</a><span>The 09:00–12:00 window follows this analysis. It is not presented as independently verified local eclipse contact times.</span></li>
            <li><a href={`${SOURCE}/README.md`}>Source attribution and reuse statement ↗</a><span>The author invites downloading and exploring the data. No standard repository licence is specified.</span></li>
          </ol>
          <details className={styles.working}>
            <summary>Data checks, assumptions &amp; reproduction</summary>
            <p>Source revision <code>{study.sourceRevision}</code>. The full CSV has 37,828 observations and two sampling gaps. The three dates shown here each have a complete ten-minute sequence and no duplicate timestamps. Their radiation values are finite and do not contain the source marker −9999.</p>
            <p>Station clock timezone, timestamp averaging convention and instrument calibration were not independently verified. We therefore align days only by their original clock labels, keep the same window as the source analysis, and do not overlay precise astronomical contacts or claim a cloud-adjusted causal confidence interval.</p>
            <p>The fitted comparison is the reference curve multiplied by a single least-squares scale factor: sum(reference × measured) / sum(reference²). Only 07:30–08:50 and 12:10–13:30 enter that fit. The 09:00–12:00 target measurements are excluded. Using both earlier and later hours makes this a retrospective comparison, not a forecast.</p>
            <p>The energy calculation uses trapezoidal integration between adjacent samples. Positive and negative differences both count. Changing reference days shows sensitivity to the comparison; it does not produce a confidence interval. Serially related ten-minute samples are not treated as independent experiments.</p>
            <p>Source SHA-256: <code>{study.sourceSha256}</code>. A hash-checked extraction script and calculation tests are maintained with this study. You can <a href="/studies/eclipse.json" download="jena-eclipse-observations.json">download the saved observations and calculation settings · JSON ↓</a> directly, without repository access.</p>
          </details>
          <p className={styles.endnote}>Historical study · published 29 October 2026. Calculations run in your browser from saved observations. No model server is involved.</p>
        </div>
      </section>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Document navigation resets scroll reliably in the current Workers router. */}
      <div className={styles.back}><a href="/">← Back to the observation register</a><a href="/notes">Read the notebook →</a></div>
    </div>
  );
}
