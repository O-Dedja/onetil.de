import { listSeries } from "@/lib/data";
import { PhenomenaGrid } from "@/components/ui/PhenomenaGrid";
import { compareEclipse } from "@/lib/eclipse";
import eclipseStudy from "@/content/studies/eclipse.json";
import styles from "./page.module.css";

export default async function Home() {
  const series = await listSeries();
  // Cards are a recent overview. Full observations remain on each dataset page
  // and in the downloads; don't hydrate two centuries of daily data here.
  const previews = series.map((s) => ({ ...s, observations: s.observations.slice(-1200) }));
  const eclipse = compareEclipse(eclipseStudy).points.filter(p => p.minute >= 420 && p.minute <= 960);
  const eclipsePath = (field: "observed" | "baseline") => eclipse.map((point, index) =>
    `${index ? "L" : "M"}${(5 + (point.minute - 420) / 540 * 230).toFixed(1)},${(110 - point[field] / 800 * 100).toFixed(1)}`,
  ).join(" ");

  return (
    <div className={styles.wrap}>
      <header className={styles.hero}>
        <p className="eyebrow">A public notebook</p>
        <h1 className={styles.heroTitle}>A record of change.</h1>
        <p className={`${styles.heroLead} measure`}>
          Sunspots, atmospheric CO₂, river levels and electricity demand. Original
          measurements, their sources, and forecasts checked against the record.
        </p>
        <div className={styles.readingGuide} aria-label="How to read the charts">
          <span><i className={styles.observedKey} /> Observed</span>
          <span><i className={styles.forecastKey} /> Projected</span>
          <span><i className={styles.intervalKey} /> Uncertainty</span>
          <span className={styles.seriesCount}>{series.length} published series · Sources and scores included</span>
        </div>
      </header>
      {series.length === 0 ? (
        <p>The observations are temporarily unavailable. Please return shortly.</p>
      ) : (
        <PhenomenaGrid initialSeries={previews} />
      )}
      <section className={styles.study} aria-labelledby="study-heading">
        <div>
          <p className="eyebrow">Study / 001 · From observation to cause</p>
          <h2 id="study-heading"><a href="/studies/eclipse">A shadow in daylight.</a></h2>
          <p>A solar eclipse, a rooftop instrument, and three days of sunlight. Examine what changed—and what a comparison can tell us.</p>
          <a href="/studies/eclipse" className={styles.studyLink}>Explore the eclipse study →</a>
        </div>
        <svg viewBox="0 0 240 120" width="240" height="120" aria-hidden="true" className={styles.studyMark}>
          <path d={eclipsePath("baseline")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 5" />
          <path d={eclipsePath("observed")} fill="none" stroke="var(--ink)" strokeWidth="2" />
        </svg>
      </section>
    </div>
  );
}
