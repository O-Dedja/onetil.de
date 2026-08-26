import Link from "next/link";
import { notFound } from "next/navigation";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { getSeries, listSeries } from "@/lib/data";
import styles from "./page.module.css";

export async function generateStaticParams() {
  const series = await listSeries();
  return series.map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const series = await getSeries(id);
  return series ? { title: series.title, description: series.summary } : { title: "Not found" };
}

export default async function DatasetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const series = await getSeries(id);
  if (!series) notFound();

  const { provenance, forecastMeta, evaluation } = series;

  return (
    <article className={styles.wrap}>
      <Link href="/data" className={styles.back}>
        ← All data
      </Link>

      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{series.title}</h1>
          {series.illustrative && <span className={styles.badge}>illustrative</span>}
        </div>
        <p className={`${styles.summary} measure`}>{series.summary}</p>
      </header>

      <TimeSeriesChart
        observations={series.observations}
        forecast={series.forecast}
        unit={provenance.units}
        seriesLabel={series.title}
      />

      <div className={styles.grid}>
        <section>
          <h2 className={styles.sectionTitle}>Provenance</h2>
          <dl className={`${styles.factList} font-mono`}>
            <Fact label="Source" value={provenance.source} />
            {provenance.sourceUrl && (
              <Fact
                label="Source URL"
                value={<a href={provenance.sourceUrl}>{provenance.sourceUrl}</a>}
              />
            )}
            <Fact label="Dataset" value={provenance.datasetName} />
            <Fact label="Retrieved" value={provenance.retrievedAt} />
            <Fact label="Frequency" value={provenance.frequency} />
            <Fact label="Units" value={provenance.units} />
            <Fact label="Geography" value={provenance.geography} />
            {provenance.transformation && (
              <Fact label="Transformation" value={provenance.transformation} />
            )}
            {provenance.missingValueTreatment && (
              <Fact label="Missing values" value={provenance.missingValueTreatment} />
            )}
          </dl>
        </section>

        {forecastMeta && (
          <section>
            <h2 className={styles.sectionTitle}>Model</h2>
            <dl className={`${styles.factList} font-mono`}>
              <Fact label="Model" value={forecastMeta.model} />
              <Fact label="Version" value={forecastMeta.modelVersion} />
              <Fact label="Horizon" value={`${forecastMeta.forecastHorizon} steps`} />
              <Fact
                label="Quantiles"
                value={forecastMeta.quantileLevels.map((q) => q.toString()).join(", ")}
              />
              {forecastMeta.evaluationMethodology && (
                <Fact label="Evaluation" value={forecastMeta.evaluationMethodology} />
              )}
            </dl>
          </section>
        )}
      </div>

      {evaluation && evaluation.length > 0 && forecastMeta && (
        <section className={styles.evalSection}>
          <h2 className={styles.sectionTitle}>Backtest</h2>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">Value</th>
                <th scope="col">Reading</th>
              </tr>
            </thead>
            <tbody>
              {evaluation.map((m) => (
                <tr key={m.metric}>
                  <td className="font-mono">{m.metric}</td>
                  <td className="font-mono">{m.value}</td>
                  <td className={styles.reading}>{m.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <CalibrationNote
            evaluation={evaluation}
            quantileLevels={forecastMeta.quantileLevels}
          />
        </section>
      )}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/**
 * A calibration read-out computed from whatever the current backtest
 * produced — never a fixed sentence, because the numbers change every
 * time the pipeline reruns and a stale claim about them would be
 * exactly the kind of false certainty this project argues against.
 */
function CalibrationNote({
  evaluation,
  quantileLevels,
}: {
  evaluation: { metric: string; value: number }[];
  quantileLevels: number[];
}) {
  const coverage = evaluation.find((m) => m.metric === "coverage")?.value;
  if (coverage === undefined) return null;

  const nominal = Math.max(...quantileLevels) - Math.min(...quantileLevels);
  const diff = coverage - nominal;
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  let reading: string;
  if (Math.abs(diff) <= 0.1) {
    reading = `close to its nominal ${pct(nominal)} target — reasonably well calibrated on this backtest.`;
  } else if (diff > 0) {
    reading = `wider than its nominal ${pct(nominal)} target — conservative, erring toward honesty about what it doesn't know rather than false precision.`;
  } else {
    reading = `narrower than its nominal ${pct(nominal)} target — overconfident on this backtest; treat the interval as a floor, not a guarantee.`;
  }

  return (
    <p className={styles.calibration}>
      This interval covered <strong>{pct(coverage)}</strong> of held-out points, {reading}
    </p>
  );
}
