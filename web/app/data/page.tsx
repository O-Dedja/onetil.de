import Link from "next/link";
import { listSeries } from "@/lib/data";
import styles from "./page.module.css";

export const metadata = {
  title: "Data Registry",
  description: "Live empirical datasets, forecast models, and backtest scores.",
};

const CATEGORY_MAP: Record<string, string> = {
  "sunspots": "Solar & Space",
  "co2-mauna-loa": "Atmosphere & Climate",
  "nile-water-level": "Rivers & Climate",
  "germany-electricity-demand": "Energy & Climate",
};

export default async function DataIndex() {
  const series = await listSeries();

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Registry · {series.length} Phenomena</p>
        <h1 className={styles.title}>All Published Empirical Series</h1>
        <p className={styles.lede}>
          Every series published on <em>onetil.de</em> is acquired automatically from official
          observatories and instrument feeds. Below is the complete catalog of active phenomena,
          their operational cadences, and forecasting models.
        </p>
      </header>

      {series.length === 0 ? (
        <p className={`${styles.empty} font-mono`}>
          The registry is empty. Run <code>scripts/run_pipeline.py</code>.
        </p>
      ) : (
        <ol className={styles.list}>
          {series.map((s) => {
            const cat = CATEGORY_MAP[s.id] || "Science";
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
                      <dd>{lastObs ? lastObs.value.toLocaleString() : "—"}</dd>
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
