import Link from "next/link";
import { listSeries } from "@/lib/data";
import styles from "./page.module.css";

export const metadata = { title: "Data" };

export default async function DataIndex() {
  const series = await listSeries();

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Data</p>
        <h1 className={styles.title}>Every series, with its source and its scorecard.</h1>
        <p className={`${styles.lede} measure`}>
          No dataset appears here without where it came from, which model
          forecast it, and how that model actually performed against data it
          hadn&rsquo;t seen.
        </p>
      </header>

      {series.length === 0 ? (
        <p className={`${styles.empty} font-mono`}>
          The registry is empty. Run <code>scripts/run_pipeline.py</code>.
        </p>
      ) : (
        <ol className={styles.list}>
          {series.map((s) => (
            <li key={s.id} className={styles.item}>
              <Link href={`/data/${s.id}`} className={styles.itemLink}>
                <div>
                  <h2 className={styles.itemTitle}>
                    {s.title}
                    {s.illustrative && <span className={styles.badge}>illustrative</span>}
                  </h2>
                  <p className={styles.itemSummary}>{s.summary}</p>
                </div>
                <dl className={`${styles.meta} font-mono`}>
                  <div>
                    <dt>Frequency</dt>
                    <dd>{s.provenance.frequency}</dd>
                  </div>
                  <div>
                    <dt>Units</dt>
                    <dd>{s.provenance.units}</dd>
                  </div>
                  <div>
                    <dt>Model</dt>
                    <dd>{s.forecastMeta?.model ?? "—"}</dd>
                  </div>
                </dl>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
