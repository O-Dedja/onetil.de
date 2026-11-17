import Link from "next/link";
import { ForecastLabLoader, type LabSummary } from "./ForecastLabLoader";
import styles from "@/app/studies/forecast-comparison/page.module.css";

export const LABS = [
  {id:"demand",name:"Electricity demand",href:"/studies/forecast-comparison"},
  {id:"wind",name:"Wind generation",href:"/studies/forecast-comparison/wind"},
  {id:"bitcoin",name:"Bitcoin",href:"/studies/forecast-comparison/bitcoin"},
];
const TEXT = {
  demand: {title:"An economy in the meter.",question:"How much electricity will Germany need next?",intro:"Live daily demand from SMARD. Three pretrained models plus fitted AutoARIMA, a shared history, and uncertainty you can explore.", source:"Daily realised consumption in GWh, from SMARD filter 410 for Germany. Complete Europe/Berlin delivery dates only. Bundesnetzagentur / SMARD, CC BY 4.0. Provisional values may be revised."},
  wind: {title:"When the wind turns.",question:"How much electricity will Germany’s wind farms generate next?",intro:"Onshore and offshore wind, together. Explore daily generation, three pretrained models plus fitted AutoARIMA, and the uncertainty of the next four weeks.",source:"Sum of observed SMARD onshore (4067) and offshore (1225) generation for Germany, in GWh. Both components must cover the same complete Europe/Berlin delivery dates. Bundesnetzagentur / SMARD, CC BY 4.0. Provisional values may be revised."},
  bitcoin: {title:"A market that never sleeps.",question:"Where might Bitcoin’s daily closing price go next?",intro:"One market, every calendar day. Compare three pretrained models and fitted AutoARIMA against Coinbase’s actual BTC-USD closing trades.",source:"Coinbase Exchange BTC-USD daily candles. The close is the final traded price in each completed UTC day, in dollars per bitcoin. The current incomplete day is excluded. This is one exchange’s market price, not a consolidated global fixing."},
};
export function ForecastLabPage({series,comparison}:{series:keyof typeof TEXT;comparison:LabSummary}) {
  const text=TEXT[series];
  const scale=series === "bitcoin" ? "daily naive differences" : "lag-seven differences";
  return <div className={styles.wrap}>
    <nav className={styles.labs} aria-label="Forecast lab series">{LABS.map(lab=><Link key={lab.id} href={lab.href} aria-current={lab.id===series ? "page" : undefined}>{lab.name}</Link>)}</nav>
    <header className={styles.hero}><p className="eyebrow">Forecasting laboratory</p><h1>{text.title}</h1><p className={styles.lead}>{text.question}</p><p>{text.intro}</p></header>
    <ForecastLabLoader key={series} summary={comparison}/>
    <details className={styles.method}><summary>How the comparison stays fair</summary><div className={styles.grid}>
      <div><h3>Same cutoff</h3><p>All models receive the same 512 daily observations and predict the next 28 days. Six non-overlapping historical windows are scored on identical observed dates; the latest origin remains unscored. AutoARIMA selects and fits its order using only that training prefix. No future covariates or imputed observations enter any model.</p></div>
      <div><h3>Honest uncertainty</h3><p>MAE scores the median. MASE uses training-only {scale}. Mean pinball loss scores q10, q50 and q90 together. Coverage and interval width remain separate. Hiding curves never changes the scoring cohort. Scores compare models within this series.</p></div>
      <div><h3>Known limits</h3><p>These are retrospective tests using revised observations, not real-time data vintages. Public model pretraining may include this series. Six windows do not establish universal superiority. No external weather forecasts or market signals enter these univariate predictions.</p></div>
    </div></details>
    <details className={styles.sources}><summary>Models, source &amp; refresh policy</summary><ul>
      <li><a href="https://github.com/amazon-science/chronos-forecasting">Amazon Chronos-2</a>: official <code>amazon/chronos-2</code> weights; direct pretrained quantiles.</li>
      <li><a href="https://github.com/google-research/timesfm/tree/v2.0.2">Google TimesFM 2.5</a>: official 200M PyTorch weights with continuous quantile head and the upstream crossing correction. Version 2.5 weights are Apache 2.0; the newer 3.0 weights restrict self-hosted production use.</li>
      <li><a href="https://github.com/mistralai/timestral">Mistral Timestral</a>: official repository and <code>mistralai/Timestral-209M</code> release verified on 16 November 2026. Code: Apache 2.0. Weights: Modified MIT; see the <a href="https://huggingface.co/mistralai/Timestral-209M/blob/main/LICENSE">model licence</a>.</li>
      <li><a href="https://github.com/Nixtla/statsforecast">StatsForecast AutoARIMA</a>: a statistical reference fitted anew at each cutoff. Bounded stepwise AICc selection uses likelihood fits, weekly seasonal candidates for electricity and wind, and nonseasonal models for Bitcoin. Its native Gaussian 80% intervals are not a guarantee of coverage.</li>
      <li><a href={comparison.source.sourceUrl}>{comparison.source.source}</a>. {text.source}</li>
    </ul><p>Every six hours, GitHub Actions fetches and validates each source, recomputes changed inputs using official weights or cutoff-specific AutoARIMA fits, and publishes complete comparisons independently. Open pages check for updates every five minutes. Source delays and overdue refreshes are shown above the chart. Inference runs on CPU runners, with no paid inference service, API key or live model server. A failed series retains its previous complete artifact. Weight revisions, package versions and input hashes accompany each download.</p></details>
  </div>;
}
