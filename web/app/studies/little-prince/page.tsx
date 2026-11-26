import type { Metadata } from "next";
import Link from "next/link";
import katex from "katex";
import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { DesertWalk } from "./DesertWalk";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "The Little Prince and the Well",
  description: "Follow a random walk through an illustrated desert and discover why the Little Prince keeps finding his way back to the well.",
  alternates: { canonical: "/studies/little-prince" },
};

const returnLimit = katex.renderToString(
  String.raw`\lim_{n\to\infty}\Pr(T\le n)=1`,
  { displayMode: true },
);

const evenSteps = katex.renderToString(
  String.raw`\Pr(S_{2n}=0)=\left(\frac{\binom{2n}{n}}{4^n}\right)^2\sim\frac{1}{\pi n}`,
  { displayMode: true },
);

export default function LittlePrince() {
  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <p className="eyebrow"><Link href="/studies">Studies</Link> / Probability</p>
        <h1>The Little Prince and the Well</h1>
        <p>The Little Prince leaves a well in the desert. Every step takes him north, south, east or west with equal chance. How long before he reaches the well again?</p>
      </header>
      <DesertWalk />
      <section className={styles.proof} aria-labelledby="return-to-well">
        <h2 id="return-to-well">Will he come back?</h2>
        <p>On his second step, one of four moves sends him back to the well. Giving him four steps leaves time for another chance to return.</p>
        <dl className={styles.odds}>
          <div><dt>Back by step 2</dt><dd>25%</dd></div>
          <div><dt>Back by step 4</dt><dd>32.8125%</dd></div>
        </dl>
        <p>Of the 256 possible four-step paths, 36 end at the well. Six stay east–west, six stay north–south, and 24 use all four directions. Sixteen of those 36 go out and back twice. The remaining 20 return for the first time at step 4, so the chance of a return by step 4 is ¼ + 20/256 = 21/64.</p>
        <p>Let <i>T</i> be the step of the first return. In this <ConceptTerm id="random-walk">random walk</ConceptTerm>, the probability of returning by step <i>n</i> tends to one.</p>
        <div className={styles.equation} dangerouslySetInnerHTML={{ __html: returnLimit }} />
        <p>There’s some chance he’ll still be away after any fixed number of steps. Each visit starts the same experiment again, so he’ll return infinitely often with probability one. This is called <ConceptTerm id="recurrence">recurrence</ConceptTerm>.</p>
        <details className={styles.details}>
          <summary>Why does the limit equal one?</summary>
          <p>At position (<i>x</i>, <i>y</i>), track <i>x</i> + <i>y</i> and <i>x</i> − <i>y</i>. Going east adds one to both. Going west subtracts one from both. North and south give the two opposite-sign pairs. Since all four pairs have the same chance, the two totals change like independent fair coins.</p>
          <p>Write <i>S</i><sub><i>k</i></sub> for his position after <i>k</i> steps. Reaching the well on step 2<i>n</i> requires both totals to be zero. Each needs exactly <i>n</i> plus signs out of 2<i>n</i>, and the two probabilities multiply. Stirling’s formula gives the approximation.</p>
          <div className={styles.equation} dangerouslySetInnerHTML={{ __html: evenSteps }} />
          <p>Adding these probabilities gives the expected number of returns. The sum diverges like the harmonic series. If the chance of ever returning were <i>r</i> &lt; 1, the chance of at least <i>j</i> returns would be <i>r</i><sup><i>j</i></sup>. Those probabilities would add up to the finite value <i>r</i>/(1 − <i>r</i>). So <i>r</i> must be one.</p>
        </details>
        <p className={styles.credit}>The desert and its well are inspired by Antoine de Saint-Exupéry’s <cite>The Little Prince</cite>. The walk is an experiment made for this study.</p>
      </section>
    </article>
  );
}
