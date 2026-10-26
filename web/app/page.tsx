import { listSeries } from "@/lib/data";
import { PhenomenaGrid } from "@/components/ui/PhenomenaGrid";
import styles from "./page.module.css";

export default async function Home() {
  const series = await listSeries();
  // Cards are a recent overview. Full observations remain on each dataset page
  // and in the downloads; don't hydrate two centuries of daily data here.
  const previews = series.map((s) => ({ ...s, observations: s.observations.slice(-1200) }));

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
    </div>
  );
}
