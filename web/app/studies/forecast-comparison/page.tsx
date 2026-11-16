import type { Metadata } from "next";
import { ForecastComparison, type Comparison } from "@/components/studies/ForecastComparison";
import comparison from "@/public/studies/forecast-comparison.json";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "An economy in the meter · Forecast comparison",
  description: "Compare genuine Chronos-2, TimesFM and Timestral forecasts of Germany electricity demand, with historical checkpoints and honest uncertainty scores.",
  alternates: { canonical: "/studies/forecast-comparison" },
};
export default function ComparisonPage() {
  return <div className={styles.wrap}>
    <header className={styles.hero}><p className="eyebrow">Forecasting laboratory / 001</p><h1>An economy in the meter.</h1><p className={styles.lead}>How much electricity will Germany need next year?</p><p>Factories slow, winters turn, and shocks arrive. Monthly electricity demand records something of that motion. Three pretrained forecasting models read the same history. Here, you can see their predictions and uncertainty together—and compare them with what happened next.</p></header>
    <ForecastComparison data={comparison as Comparison}/>
    <section className={styles.method}><h2>Same evidence. Same examination.</h2><div className={styles.grid}>
      <div><h3>01 / Freeze the origin</h3><p>Annual December origins from 2019 through 2024 supply non-overlapping, complete twelve-month test windows when observations exist. The final observed month supplies a live forecast. Models receive at most 120 monthly values ending at the origin, with no future covariates, tuning or imputed observations.</p></div>
      <div><h3>02 / Score distributions</h3><p>Every model predicts q10, q50 and q90 on identical months. Mean pinball loss averages the three quantile losses equally. MAE scores the median. Seasonal MASE scales that error by training-only annual differences. Aggregate scores use only complete checkpoints shared by all three models, regardless of which curves are visible.</p></div>
      <div><h3>03 / Keep the limits</h3><p>These are retrospective tests using today’s revised data, not real-time data vintages. Foundation-model pretraining may have seen this public series or overlapping dates. Prefix isolation prevents inference-time leakage; it cannot prove pretraining independence. Six annual windows do not establish a universal winner or long-run calibration.</p></div>
    </div></section>
    <section className={styles.sources}><h2>Models &amp; source record</h2><ul>
      <li><a href="https://github.com/amazon-science/chronos-forecasting">Amazon Chronos-2</a>: official <code>amazon/chronos-2</code> weights; direct pretrained quantiles.</li>
      <li><a href="https://github.com/google-research/timesfm/tree/v2.0.2">Google TimesFM 2.5</a>: official 200M PyTorch weights with continuous quantile head and the upstream crossing correction. Version 2.5 weights are Apache 2.0; the newer 3.0 weights restrict self-hosted production use.</li>
      <li><a href="https://github.com/mistralai/timestral">Mistral Timestral</a>: official repository and <code>mistralai/Timestral-209M</code> release verified on 16 November 2026. Code: Apache 2.0. Weights: Modified MIT; see the <a href="https://huggingface.co/mistralai/Timestral-209M/blob/main/LICENSE">model licence</a>.</li>
      <li><a href={comparison.source.sourceUrl}>Our World in Data / Ember: Germany monthly electricity demand</a>. TWh; source retrieved {comparison.source.retrievedAt.slice(0,10)}. Electricity demand is an economic indicator, not a direct measurement of GDP.</li>
    </ul><p>All inference runs on GitHub Actions CPU runners using downloadable weights. No paid inference service, API key or live model server. A failed run preserves the previous complete artifact; pending output is never replaced with a baseline labelled as a neural model. Weight revisions, package versions, input hashes and calculation settings accompany the downloadable artifact.</p></section>
  </div>;
}
