import { ConceptTerm } from "@/components/ui/ConceptGuide";
import Link from "next/link";
import { ForecastLabLoader, type LabSummary } from "./ForecastLabLoader";
import catalog from "../../../data/forecast-labs.json";
import { PublicationNotice } from "./PublicationNotice";
import {LabSeriesNav} from './LabSeriesNav';
import styles from "@/app/studies/forecast-comparison/page.module.css";

export const LABS = Object.entries(catalog).map(([id,p])=>({id,name:p.label,href:p.href}));
const TEXT=catalog;
export function ForecastLabPage({series,comparison}:{series:keyof typeof TEXT;comparison:LabSummary}) {
  const text=TEXT[series];
  const hourly=text.frequency==="hourly";
  const scale=text.seasonLength===24?"lag-24 hourly differences (the same hour on the previous day)":text.seasonLength===1?"daily naive differences":"lag-seven differences";
  return <div className={styles.wrap}>
    <Link href="/data" className={styles.back}>← All observations</Link>
    <LabSeriesNav labs={LABS} active={series}/>
    <header className={styles.hero}><p className="eyebrow">Forecasting laboratory</p><h1>{text.pageTitle}</h1><p className={styles.lead}>{text.question}</p><p>{text.intro}</p></header>
    <PublicationNotice initial={comparison.publication} artifactUrl={comparison.artifactUrl}/>
    <ForecastLabLoader key={series} summary={comparison}/>
    <details className={styles.method}><summary>How the comparison stays fair</summary><div className={styles.grid}>
      <div><h3>Same cutoff</h3><p>All models receive the same 512 {hourly?"hourly":"daily"} observations and predict the next {text.horizon} {hourly?"hours":"days"}. Six non-overlapping historical windows are scored on identical observed dates; the latest <ConceptTerm id="forecast-origin">forecast origin</ConceptTerm> remains unscored. AutoARIMA selects and fits its order using only that training prefix. No future covariates or imputed observations enter any model.</p></div>
      <div><h3>Honest uncertainty</h3><p>MAE scores the median. MASE uses training-only {scale}. Mean pinball loss scores three <ConceptTerm id="quantile">quantiles</ConceptTerm> together: q10, q50 and q90. Coverage and interval width remain separate. Hiding curves never changes the scoring cohort. Scores compare models within this series.</p></div>
      <div><h3>Known limits</h3><p>These <ConceptTerm id="backtest">backtests</ConceptTerm> use revised observations, not real-time data vintages. Public model pretraining may include this series. Six windows do not establish universal superiority. No external weather forecasts or market signals enter these univariate predictions.</p></div>
    </div></details>
    <details className={styles.sources}><summary>Models, source &amp; refresh policy</summary><ul>
      <li><a href="https://github.com/amazon-science/chronos-forecasting">Amazon Chronos-2</a>: official <code>amazon/chronos-2</code> weights; direct pretrained quantiles.</li>
      <li><a href="https://github.com/google-research/timesfm/tree/v2.0.2">Google TimesFM 2.5</a>: official 200M PyTorch weights with continuous quantile head and the upstream crossing correction. Version 2.5 weights are Apache 2.0; the newer 3.0 weights restrict self-hosted production use.</li>
      <li><a href="https://github.com/mistralai/timestral">Mistral Timestral</a>: official repository and <code>mistralai/Timestral-209M</code> release verified on 16 November 2026. Code: Apache 2.0. Weights: Modified MIT; see the <a href="https://huggingface.co/mistralai/Timestral-209M/blob/main/LICENSE">model licence</a>.</li>
      <li><a href="https://github.com/Nixtla/statsforecast">StatsForecast AutoARIMA</a>: a statistical reference fitted anew at each cutoff. Bounded stepwise AICc selection uses likelihood fits, daily seasonal candidates for hourly records, weekly seasonal candidates for daily human activity, and nonseasonal candidates for Bitcoin and sea ice. Its native Gaussian 80% intervals are not a guarantee of coverage.</li>
      <li><a href={comparison.source.sourceUrl}>{comparison.source.source}</a>. {text.sourceNotes}</li>
    </ul><p>GitHub Actions checks hourly series every hour and daily series every six hours, recomputes changed inputs using official weights or cutoff-specific AutoARIMA fits, and publishes complete comparisons independently. Open pages check for updates every five minutes. Source delays, historical gaps and backfill progress are shown above the chart. A first historical snapshot may be explicitly labelled delayed; daily updates retain the previous forecast when yesterday is missing. Hourly updates advance with the latest complete published hour within the stated source delay; gaps or excessive delays retain the previous comparison. Inference runs on CPU runners, with no paid inference service, API key or live model server. A failed series retains its previous complete artifact. Weight revisions, package versions and input hashes accompany each download.</p></details>
  </div>;
}
