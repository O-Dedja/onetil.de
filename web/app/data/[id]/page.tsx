import Link from "next/link";
import { notFound } from "next/navigation";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { DatasetActions } from "@/components/ui/DatasetActions";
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
      {/* Top navigation row */}
      <div className={styles.navRow}>
        <Link href="/data" className={styles.back}>
          ← All phenomena
        </Link>
        <DatasetActions series={series} />
      </div>

      {/* Header section */}
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{series.title}</h1>
          {series.illustrative && <span className={styles.badge}>illustrative</span>}
          {forecastMeta && (
            <span className={styles.modelChip}>
              Model: {forecastMeta.model}
            </span>
          )}
        </div>
        <p className={`${styles.summary} measure`}>{series.summary}</p>
      </header>

      {/* Primary Plotly-grade Interactive Chart */}
      <section className={styles.chartSection} aria-label="Interactive Time Series Chart">
        <TimeSeriesChart
          observations={series.observations}
          forecast={series.forecast}
          unit={provenance.units}
          seriesLabel={series.title}
        />
      </section>

      {/* Backtest & Empirical Calibration Cards */}
      {evaluation && evaluation.length > 0 && forecastMeta && (
        <section className={styles.evalSection}>
          <div className={styles.sectionHeaderRow}>
            <h2 className={styles.sectionTitle}>Backtest & Calibration</h2>
            <span className={styles.evalMethod}>
              {forecastMeta.evaluationMethodology ?? "Rolling-origin evaluation"}
            </span>
          </div>

          <div className={styles.kpiGrid}>
            {evaluation.map((m) => {
              const isMase = m.metric.toLowerCase() === "mase";
              const isCoverage = m.metric.toLowerCase() === "coverage";
              const maseBeats = isMase && m.value < 1.0;

              return (
                <div key={m.metric} className={styles.kpiCard}>
                  <div className={styles.kpiHead}>
                    <span className={styles.kpiMetric}>{m.metric.toUpperCase()}</span>
                    {isMase && (
                      <span
                        className={
                          maseBeats ? styles.badgeSuccess : styles.badgeWarning
                        }
                      >
                        {maseBeats ? "Beats Baseline" : "Lags Baseline"}
                      </span>
                    )}
                    {isCoverage && (
                      <span className={styles.badgeNeutral}>
                        Nominal {Math.round(Math.max(...forecastMeta.quantileLevels) * 100 - Math.min(...forecastMeta.quantileLevels) * 100)}%
                      </span>
                    )}
                  </div>
                  <div className={`${styles.kpiValue} font-mono`}>
                    {isCoverage ? `${Math.round(m.value * 100)}%` : m.value}
                  </div>
                  {m.description && (
                    <p className={styles.kpiDesc}>{m.description}</p>
                  )}
                </div>
              );
            })}
          </div>

          <CalibrationNote
            evaluation={evaluation}
            quantileLevels={forecastMeta.quantileLevels}
          />
        </section>
      )}

      {/* Provenance & Pipeline Specifications Grid */}
      <div className={styles.grid}>
        <section className={styles.specSection}>
          <h2 className={styles.sectionTitle}>Provenance</h2>
          <dl className={`${styles.factList} font-mono`}>
            <Fact label="Source" value={provenance.source} />
            {provenance.sourceUrl && (
              <Fact
                label="Source URL"
                value={
                  <a
                    href={provenance.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.extLink}
                  >
                    {provenance.sourceUrl} ↗
                  </a>
                }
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
          <section className={styles.specSection}>
            <h2 className={styles.sectionTitle}>Forecasting Architecture</h2>
            <dl className={`${styles.factList} font-mono`}>
              <Fact label="Model" value={forecastMeta.model} />
              <Fact label="Version" value={forecastMeta.modelVersion} />
              <Fact label="Horizon" value={`${forecastMeta.forecastHorizon} steps (${provenance.frequency})`} />
              <Fact
                label="Quantiles"
                value={forecastMeta.quantileLevels.map((q) => q.toString()).join(", ")}
              />
              {forecastMeta.evaluationMethodology && (
                <Fact label="Methodology" value={forecastMeta.evaluationMethodology} />
              )}
            </dl>
          </section>
        )}
      </div>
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
 * time the pipeline reruns.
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
  let statusClass = styles.calibNeutral;
  if (Math.abs(diff) <= 0.1) {
    reading = `close to its nominal ${pct(nominal)} target — reasonably well calibrated on this empirical backtest.`;
    statusClass = styles.calibSuccess;
  } else if (diff > 0) {
    reading = `wider than its nominal ${pct(nominal)} target — conservative, erring toward honesty about what it doesn't know rather than false precision.`;
    statusClass = styles.calibNeutral;
  } else {
    reading = `narrower than its nominal ${pct(nominal)} target — overconfident on this empirical backtest; treat the interval as a floor, not a guarantee.`;
    statusClass = styles.calibWarning;
  }

  return (
    <div className={`${styles.calibration} ${statusClass}`}>
      <span className={styles.calibIcon}>ℹ</span>
      <p className={styles.calibText}>
        This prediction interval covered <strong>{pct(coverage)}</strong> of held-out
        points ({reading})
      </p>
    </div>
  );
}
