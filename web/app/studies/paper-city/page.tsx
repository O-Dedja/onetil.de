import type { Metadata } from "next";
import Link from "next/link";
import katex from "katex";
import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { CityWalk } from "./CityWalk";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "The Paper City",
  description: "Follow a fair random walk through a fictional city and see why it returns to its starting square infinitely often.",
  alternates: { canonical: "/studies/paper-city" },
};

const returnLimit = katex.renderToString(
  String.raw`\lim_{n\to\infty}\Pr(T\le n)=1`,
  { displayMode: true },
);

const evenSteps = katex.renderToString(
  String.raw`\Pr(S_{2n}=0)=\left(\frac{\binom{2n}{n}}{4^n}\right)^2\sim\frac{1}{\pi n}`,
  { displayMode: true },
);

export default function PaperCity() {
  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <p className="eyebrow"><Link href="/studies">Studies</Link> / Probability</p>
        <h1>The Paper City</h1>
        <p>Start in the square. At each intersection, go north, south, east or west, each with a one-in-four chance. How long before you find yourself back where you started?</p>
      </header>
      <CityWalk />
      <section className={styles.proof} aria-labelledby="paper-city-return">
        <h2 id="paper-city-return">Will you come back?</h2>
        <p>In this <ConceptTerm id="random-walk"/>, let <i>T</i> be the step of the first return. The chance of returning by step <i>n</i> tends to one as you give the walker more time.</p>
        <div className={styles.equation} dangerouslySetInnerHTML={{ __html: returnLimit }} />
        <p>There is some chance you’ll still be waiting after any fixed number of steps. Every return starts the same experiment again, so the walk comes back infinitely often with probability one. This property is called <ConceptTerm id="recurrence"/>.</p>
        <details className={styles.details}>
          <summary>Why does the limit equal one?</summary>
          <p>Write the position after <i>k</i> steps as <i>S</i><sub>k</sub> = (<i>x</i>, <i>y</i>). The four possible moves make <i>x</i> + <i>y</i> and <i>x</i> − <i>y</i> change by independent fair signs. All four pairs of signs are equally likely. Both coordinates must be zero for the walker to be in the square. That can happen only at even steps.</p>
          <div className={styles.equation} dangerouslySetInnerHTML={{ __html: evenSteps }} />
          <p>This is the chance of being in the square at step 2<i>n</i>, counting all visits. Stirling’s formula gives the approximation. Summing those probabilities gives the expected number of returns, and the sum diverges like the harmonic series.</p>
          <p>If the chance of ever returning were <i>r</i> &lt; 1, the chance of making at least <i>j</i> returns would be <i>r</i><sup><i>j</i></sup>. Fresh independent steps begin after each return. Those probabilities sum to the finite number <i>r</i>/(1 − <i>r</i>). The expected number of returns is infinite, so <i>r</i> must equal one.</p>
        </details>
      </section>
    </article>
  );
}
