import { ConceptTerm } from "@/components/ui/ConceptGuide";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { DatasetActions } from "@/components/ui/DatasetActions";
import { forecastCatalog, savedForecast } from "@/lib/forecasting";
import { getSavedForecastStore } from "@/lib/precomputed-data";
import { getSeries, listSeries } from "@/lib/data";
import { formatValue, formatDate, isHistorical } from "@/lib/presentation";
import styles from "./page.module.css";

export const dynamicParams = false;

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
  const lastObservation = series.observations.at(-1);
  const forecastEnd = series.forecast?.at(-1);
  const historical = isHistorical(series);
  const store = getSavedForecastStore(series.id);
  const available = forecastCatalog(series, store).models.find(model => model.model === "chronos-2");
  const origin = available?.origins.at(-1);
  const initialForecast = origin ? savedForecast(series, {
    id: series.id, model: "chronos-2", origin,
    horizon: Math.min(available!.maxHorizon, forecastMeta?.forecastHorizon ?? (provenance.frequency === "daily" ? 30 : 12)),
  }, store) : undefined;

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
        </div>
        <p className={`${styles.summary} measure`}>{series.summary}</p>
        <p className={styles.observationMeta}>
          {lastObservation && <>Last observation <time dateTime={lastObservation.date}>{formatDate(lastObservation.date)}</time> · {formatValue(lastObservation.value)} {provenance.units}<br /></>}
          Source retrieved <time dateTime={provenance.retrievedAt}>{formatDate(provenance.retrievedAt)}</time> · {provenance.frequency}
        </p>
        {series.id === "rhine-kaub-water-level" && (
          <p className={styles.contextNote}>An accumulating record with {series.observations.length} complete observed days. The official rolling feed covers about one month; history accumulates with each refresh. Levels are relative to the local gauge zero, not sea level or discharge; readings below zero are possible. These provisional readings and short-record forecasts are exploratory.</p>
        )}
        {historical ? (
          <p className={styles.contextNote}>Historical record, AD 622–1284. This archive has no current published forecast and describes no present-day river conditions. Use the model controls below to test forecasts within the historical record.</p>
        ) : forecastEnd ? (
          <p className={styles.contextNote}>Published forecast through {formatDate(forecastEnd.date)}, fitted at the last observation date shown above. Retrieval time and observation time are distinct; a recent retrieval does not guarantee a recent measurement.</p>
        ) : null}
      </header>

      {/* Published observations and the model fitted at their final date. */}
      <section className={styles.chartSection} aria-label="Interactive Time Series Chart">
        <TimeSeriesChart
          observations={series.observations}
          forecast={series.forecast}
          unit={provenance.units}
          seriesLabel={series.title}
          datasetId={series.id}
          initialForecast={initialForecast}
          frequency={provenance.frequency}
          forecastMeta={forecastMeta}
        />
        {series.id === "sunspots" && (
          <p className={styles.modelNote}>This statistical baseline is unconstrained. Its interval can extend beyond physical bounds; a negative bound is model uncertainty, not a possible negative measurement.</p>
        )}
      </section>

      {/* Backtest & Empirical Calibration Cards */}
      {evaluation && evaluation.length > 0 && forecastMeta && (
        <section className={styles.evalSection}>
          <div className={styles.sectionHeaderRow}>
            <h2 className={styles.sectionTitle}>Published forecast backtest</h2>
            <span className={styles.evalMethod}>
              {forecastMeta.evaluationMethodology ?? "Held-out evaluation"}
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
                        {maseBeats ? "Below scale" : "At or above scale"}
                      </span>
                    )}
                    {isCoverage && (
                      <span className={styles.badgeNeutral}>
                        Nominal {Math.round(Math.max(...forecastMeta.quantileLevels) * 100 - Math.min(...forecastMeta.quantileLevels) * 100)}%
                      </span>
                    )}
                  </div>
                  <div className={`${styles.kpiValue} font-mono`}>
                    {isCoverage ? `${Math.round(m.value * 100)}%` : formatValue(m.value)}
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
            <h2 className={styles.sectionTitle}>Forecast specification</h2>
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

  if (quantileLevels.length < 2 || !Number.isFinite(coverage)) return null;
  const nominal = Math.max(...quantileLevels) - Math.min(...quantileLevels);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const difference = Math.round((coverage - nominal) * 100);
  const reading = difference === 0
    ? "equal to the nominal target on this holdout"
    : `${Math.abs(difference)} percentage points ${difference < 0 ? "below" : "above"} the nominal target`;
  const statusClass = coverage < nominal - 0.1 ? styles.calibWarning : styles.calibNeutral;

  return (
    <div className={`${styles.calibration} ${statusClass}`}>
      <span className={styles.calibIcon}>ℹ</span>
      <p className={styles.calibText}>
        This <ConceptTerm id="prediction-interval">prediction interval</ConceptTerm> covered <strong>{pct(coverage)}</strong> of held-out
        points against a nominal <strong>{pct(nominal)}</strong> target: {reading}.
        This single holdout is limited evidence, not a guarantee of future calibration.
        <ConceptTerm id="mase">MASE</ConceptTerm> compares error to an in-sample naive error scale; it is not a head-to-head forecast test.
      </p>
    </div>
  );
}
