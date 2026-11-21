import { ConceptTerm } from "@/components/ui/ConceptGuide";
import styles from "./page.module.css";

export const metadata = {
  title: "Colophon",
  description:
    "The engineering, typography, design principles, and epistemic philosophy behind onetil.de.",
};

export default function Colophon() {
  return (
    <article className={styles.wrap}>
      <header className={styles.header}>
        <p className="eyebrow">Colophon</p>
        <h1 className={styles.title}>A notebook built to be checked.</h1>
      </header>

      <div className="prose">
        <h2>MUTU</h2>
        <p>
          <em>onetil.de</em> is built against the MUTU design doctrine:
        </p>
        <ul>
          <li>
            <strong>Minimal</strong>: Every line, pixel, and byte must earn its place.
            Unnecessary ornamentation, marketing slogans, and synthetic noise are stripped away
            so that the empirical phenomenon remains the hero.
          </li>
          <li>
            <strong>Universal</strong>: Resilient across screen sizes, input methods, network
            conditions, and assistive technologies. Accessible table alternatives and semantic markup
            ensure data is never hidden behind visual exclusivity.
          </li>
          <li>
            <strong>Useful</strong>: Not a dashboard for vanity metrics, but an honest scientific instrument.
            Every dataset provides raw numbers, stated model uncertainty, and empirical backtest scores.
          </li>
          <li>
            <strong>Timeless</strong>: Typography rooted in centuries of legible print (Libre Caslon
            and IBM Plex), decoupled from transient design fads, vendored locally so this archive
            survives decades into the future.
          </li>
        </ul>

        <h2>How It&rsquo;s Built</h2>
        <p>
          The system is split into two cleanly decoupled halves across a single file-based contract:
        </p>
        <ol>
          <li>
            <strong>The Python Engine (<code>onetil_engine</code>)</strong>:
            Fetches observations from documented public sources, accumulates history in
            CSV files, and evaluates forecasts against held-out observations. Published
            forecasts carry their model and evaluation method. GitHub Actions computes pretrained-model forecasts and fitted statistical
            references before publication. The website serves saved results without a paid inference service. Only observations through the chosen
            forecast origin enter the model; later observations remain available for comparison.
          </li>
          <li>
            <strong>The Web Portal (Next.js + TypeScript)</strong>:
            Built with React, D3 and Plotly. Long series are downsampled for drawing so the page
            remains usable across screen sizes. Downsampling approximates the visual
            shape; it does not preserve every extremum. Full observations remain
            available in the downloadable data.
          </li>
        </ol>

        <h2>On Epistemic Honesty</h2>
        <p>
          Nothing here is allowed to look more certain than it actually is.
        </p>
        <p>
          Solid lines mark source observations. Dashed lines mark model projections.
          Shaded bands show the model’s stated <ConceptTerm id="prediction-interval">prediction interval</ConceptTerm>.
          <ConceptTerm id="backtest">Backtests</ConceptTerm> report <ConceptTerm id="coverage">interval coverage</ConceptTerm>, the
          share of held-out observations inside that interval. A nominal 80% target and
          measured coverage are different quantities, and a short holdout cannot prove
          long-run calibration.
        </p>
        <p>
          Errors, coverage, source dates, and model assumptions stay beside the forecast.
          A favorable score on one holdout is evidence about that holdout, not proof of
          future skill. Historical series and old forecasts retain their dates; a
          refreshed page does not make an old observation current.
        </p>

        <h2>Typography & Palette</h2>
        <p>
          Set in <strong>Libre Caslon Text</strong> for assertive display titles, <strong>IBM Plex Sans</strong> for
          reading prose, and <strong>IBM Plex Mono</strong> for all numerals, timestamps, and coordinates.
          The primary accent is <em>Preußischblau</em> (Prussian Blue, <code>#1b3a5c</code>), the historic pigment of
          architectural blueprints and astronomical notebooks.
        </p>
      </div>
    </article>
  );
}
