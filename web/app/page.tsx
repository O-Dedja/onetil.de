import { listSeries } from "@/lib/data";
import { PhenomenaGrid } from "@/components/ui/PhenomenaGrid";
import styles from "./page.module.css";

export default async function Home() {
  const series = await listSeries();

  const lastRefreshed = series.length
    ? series
        .map((s) => s.provenance.retrievedAt)
        .sort()
        .at(-1) ?? null
    : null;

  return (
    <div className={styles.wrap}>
      <header className={styles.hero}>
        <div className={styles.heroEyebrowRow}>
          <span className="eyebrow">Public Forecasting Instrument</span>
          {lastRefreshed && (
            <span className={`${styles.lastUpdate} font-mono`}>
              Refreshed {formatTimestamp(lastRefreshed)}
            </span>
          )}
        </div>

        <h1 className={styles.heroTitle}>
          Where continuous reality meets honest forecasting.
        </h1>

        <p className={`${styles.heroLead} measure`}>
          A mathematical notebook and public data instrument. Real, continuously updating
          phenomena—solar activity, atmospheric carbon, earthquakes, and geomagnetic storms—fetched,
          forecast, and scored automatically without hand-typing or false certainty.
        </p>

        {/* Epistemic Pillars Bar */}
        <div className={styles.pillarsBar}>
          <div className={styles.pillar}>
            <span className={styles.pillarVal}>4</span>
            <span className={styles.pillarDesc}>Live Feeds</span>
          </div>
          <div className={styles.pillarDivider} />
          <div className={styles.pillar}>
            <span className={styles.pillarVal}>100%</span>
            <span className={styles.pillarDesc}>Empirical Data</span>
          </div>
          <div className={styles.pillarDivider} />
          <div className={styles.pillar}>
            <span className={styles.pillarVal}>Stated</span>
            <span className={styles.pillarDesc}>Quantile Intervals</span>
          </div>
          <div className={styles.pillarDivider} />
          <div className={styles.pillar}>
            <span className={styles.pillarVal}>Scored</span>
            <span className={styles.pillarDesc}>Empirical Backtests</span>
          </div>
        </div>
      </header>

      {series.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={`${styles.empty} font-mono`}>
            The registry is empty. Run <code>scripts/run_pipeline.py</code>, or wait for
            the scheduled refresh—see <code>.github/workflows/refresh-data.yml</code>.
          </p>
        </div>
      ) : (
        <PhenomenaGrid initialSeries={series} lastRefreshed={lastRefreshed} />
      )}
    </div>
  );
}

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString("en", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
