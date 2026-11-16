import type { Metadata } from "next";
import { ForecastComparison, type Comparison } from "@/components/studies/ForecastComparison";
import comparison from "@/public/studies/forecast-comparison.json";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "An economy in the meter · Forecast comparison",
  description: "Compare genuine Chronos-2, TimesFM and Timestral forecasts of live daily Germany electricity demand, with historical checkpoints and honest uncertainty scores.",
  alternates: { canonical: "/studies/forecast-comparison" },
};
export default function ComparisonPage() {
  return <div className={styles.wrap}>
    <header className={styles.hero}><p className="eyebrow">Forecasting laboratory / 001</p><h1>An economy in the meter.</h1><p className={styles.lead}>How much electricity will Germany need next?</p><p>Germany’s daily electricity demand, refreshed every six hours from the official SMARD feed. Compare three pretrained models, explore their uncertainty, and test past forecasts.</p></header>
    <ForecastComparison data={comparison as Comparison}/>
    <details className={styles.method}><summary>How the comparison stays fair</summary><div className={styles.grid}>
      <div><h3>Same cutoff</h3><p>All models receive the same 512 daily observations and predict the next 28 days. Six non-overlapping historical windows are scored on identical observed dates; the latest origin remains unscored. No future covariates, tuning or imputed observations.</p></div>
      <div><h3>Honest uncertainty</h3><p>MAE scores the median. MASE uses training-only lag-seven differences. Mean pinball loss scores q10, q50 and q90 together. Coverage and interval width remain separate. Hiding curves never changes the scoring cohort.</p></div>
      <div><h3>Known limits</h3><p>SMARD values are provisional and may be revised. These are retrospective tests using revised observations, not real-time data vintages. Public model pretraining may include this series. Six windows do not establish universal superiority.</p></div>
    </div></details>
    <details className={styles.sources}><summary>Models, source &amp; refresh policy</summary><ul>
      <li><a href="https://github.com/amazon-science/chronos-forecasting">Amazon Chronos-2</a>: official <code>amazon/chronos-2</code> weights; direct pretrained quantiles.</li>
      <li><a href="https://github.com/google-research/timesfm/tree/v2.0.2">Google TimesFM 2.5</a>: official 200M PyTorch weights with continuous quantile head and the upstream crossing correction. Version 2.5 weights are Apache 2.0; the newer 3.0 weights restrict self-hosted production use.</li>
      <li><a href="https://github.com/mistralai/timestral">Mistral Timestral</a>: official repository and <code>mistralai/Timestral-209M</code> release verified on 16 November 2026. Code: Apache 2.0. Weights: Modified MIT; see the <a href="https://huggingface.co/mistralai/Timestral-209M/blob/main/LICENSE">model licence</a>.</li>
      <li><a href={comparison.source.sourceUrl}>{comparison.source.source}</a>. Daily realised consumption in GWh, from SMARD filter 410 for Germany. Complete Europe/Berlin delivery dates only; current-day and missing values are excluded. Bundesnetzagentur / SMARD, CC BY 4.0. Electricity demand is an economic indicator, not GDP.</li>
    </ul><p>Every six hours, GitHub Actions fetches and validates the source, recomputes changed inputs using official weights, and publishes a complete comparison. Open pages check for new publications every five minutes. Source delays and overdue refreshes are shown above the chart. All inference runs on CPU runners. No paid inference service, API key or live model server. A failed run preserves the previous complete artifact; pending output is never replaced with a baseline labelled as a neural model. Weight revisions, package versions, input hashes and calculation settings accompany the downloadable artifact.</p></details>
  </div>;
}
