import Link from "next/link";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { listSeries } from "@/lib/data";
import styles from "./page.module.css";

export default async function Home() {
  const series = await listSeries();

  const lastRefreshed = series.length
    ? series
        .map((s) => s.provenance.retrievedAt)
        .sort()
        .at(-1)
    : null;

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">
          Phenomena
          {lastRefreshed && (
            <> · updated automatically · last refresh {formatTimestamp(lastRefreshed)}</>
          )}
        </p>
      </header>

      {series.length === 0 ? (
        <p className={`${styles.empty} font-mono`}>
          The registry is empty. Run <code>scripts/run_pipeline.py</code>, or
          wait for the scheduled refresh — see{" "}
          <code>.github/workflows/refresh-data.yml</code>.
        </p>
      ) : (
        <div className={styles.grid}>
          {series.map((s) => (
            <Link key={s.id} href={`/data/${s.id}`} className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>{s.title}</h2>
                {s.illustrative && <span className={styles.badge}>illustrative</span>}
              </div>
              <TimeSeriesChart
                observations={s.observations}
                forecast={s.forecast}
                unit={s.provenance.units}
                seriesLabel={s.title}
                compact
              />
              <p className={`${styles.cardMeta} font-mono`}>
                {s.provenance.units} · {s.provenance.frequency}
              </p>
            </Link>
          ))}
        </div>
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
