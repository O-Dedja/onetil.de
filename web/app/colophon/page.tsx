import { ConceptTerm } from "@/components/ui/ConceptGuide";
import styles from "./page.module.css";

export const metadata = {
  title: "Colophon",
  description: "The principles, methods, and typefaces behind onetil.de.",
  alternates: { canonical: "/colophon" },
};

export default function Colophon() {
  return (
    <article className={styles.wrap}>
      <header className={styles.header}>
        <h1 className={styles.title}>Colophon</h1>
        <p>onetil is a public notebook for following measurements over time and checking forecasts against what happens next.</p>
      </header>
      <section className={styles.section}>
        <h2>Design principles <span>(MUTU)</span></h2>
        <dl className={styles.principles}>
          <dt>Minimal</dt><dd>Use what the purpose requires, and make the essential easy to find.</dd>
          <dt>Universal</dt><dd>Make the work understandable and usable across differences in ability, experience, and circumstance.</dd>
          <dt>Timeless</dt><dd>Build the work so people can understand and maintain it as tools and tastes change.</dd>
          <dt>Useful</dt><dd>Judge the work by what it helps people understand, decide, or do.</dd>
        </dl>
      </section>
      <section className={styles.section}>
        <h2>How to check a forecast</h2>
        <p>Python collects public observations. GitHub Actions runs the models using only measurements dated on or before each forecast’s starting point. You can download the full series, including readings a chart may skip for legibility.</p>
        <p>A shaded <ConceptTerm id="prediction-interval">prediction interval</ConceptTerm> gives the model’s expected range. In a <ConceptTerm id="backtest">backtest</ConceptTerm>, <ConceptTerm id="coverage">coverage</ConceptTerm> tells you how often later readings actually fell inside it.</p>
      </section>
      <section className={styles.section}>
        <h2>Type and colour</h2>
        <p>Libre Caslon Text for headings, IBM Plex Sans for prose, and IBM Plex Mono for figures. All three are served locally. The accent is Prussian blue.</p>
      </section>
    </article>
  );
}
