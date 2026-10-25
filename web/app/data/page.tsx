import Link from "next/link";
import { listSeries } from "@/lib/data";
import { categoryFor, formatValue } from "@/lib/presentation";
import styles from "./page.module.css";

export const metadata = {
  title: "Data Registry",
  description: "Published observations, forecast models, and held-out scores.",
};

export default async function DataIndex() {
  const series = await listSeries();

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Registry · {series.length} Phenomena</p>
        <h1 className={styles.title}>The observation register</h1>
        <p className={styles.lede}>
          Each series traces back to a named source. Explore the observations, the published
          forecast, and the held-out results. Retrieval dates and historical coverage are shown
          alongside the data; a forecast is always conditional on its observation window.
        </p>
      </header>

      {series.length === 0 ? (
        <p className={`${styles.empty} font-mono`}>
          The observations are temporarily unavailable. Please return shortly.
        </p>
      ) : (
        <ol className={styles.list}>
          {series.map((s) => {
            const cat = categoryFor(s.id);
            const lastObs = s.observations[s.observations.length - 1];

            return (
              <li key={s.id} className={styles.item}>
                <Link href={`/data/${s.id}`} className={styles.itemLink}>
                  <div className={styles.itemMain}>
                    <div className={styles.categoryRow}>
                      <span className={styles.catChip}>{cat}</span>
                      {s.illustrative && <span className={styles.badge}>illustrative</span>}
                    </div>
                    <h2 className={styles.itemTitle}>{s.title}</h2>
                    <p className={styles.itemSummary}>{s.summary}</p>
                  </div>

                  <dl className={`${styles.meta} font-mono`}>
                    <div>
                      <dt>Cadence</dt>
                      <dd>{s.provenance.frequency}</dd>
                    </div>
                    <div>
                      <dt>Units</dt>
                      <dd>{s.provenance.units}</dd>
                    </div>
                    <div>
                      <dt>Model</dt>
                      <dd className={styles.modelVal}>{s.forecastMeta?.model ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>Latest</dt>
                      <dd>{lastObs ? formatValue(lastObs.value) : "—"}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
