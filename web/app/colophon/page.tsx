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
        <h1 className={styles.title}>The Craft & Epistemic Thesis</h1>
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
            Fetches live telemetry from public scientific instruments (SILSO, NOAA GML, USGS, NOAA SWPC),
            accumulates rolling histories in CSV format, computes rolling-origin backtests, and runs
            either foundation time-series forecasters (Chronos-2) or rigorous statistical baselines
            (Seasonal-Naive with closed-form Hyndman intervals, or Naive-Drift).
          </li>
          <li>
            <strong>The Web Portal (Next.js + TypeScript)</strong>:
            Built on modern React and D3. To maintain sub-second response times even when rendering
            dense high-frequency datasets (such as 76,000+ daily sunspot observations spanning two centuries),
            the client uses the Largest Triangle Three Buckets (LTTB) downsampling algorithm to preserve
            every peak, trough, and inflection point at 60 frames per second.
          </li>
        </ol>

        <h2>On Epistemic Honesty</h2>
        <p>
          Nothing here is allowed to look more certain than it actually is.
        </p>
        <p>
          Solid lines mark empirical observations recorded by physical instruments. Dashed lines
          mark model projections. Shaded bands represent empirical quantile prediction intervals.
          Crucially, every forecast is backtested and scored for <em>interval coverage</em>—evaluating
          whether a claimed 80% interval actually contained 80% of unseen observations.
        </p>
        <p>
          When a model is overconfident, conservative, or underperforming a naive persistence baseline,
          the system reports it explicitly. Epistemic humility is not a disclaimer; it is the core metric.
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
