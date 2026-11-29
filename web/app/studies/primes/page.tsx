import type { Metadata } from "next";
import Link from "next/link";
import katex from "katex";
import { PrimeExplorer } from "./PrimeExplorer";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "The spacing of primes",
  description: "Explore the first million integers, reveal prime gaps and twin primes, and compare the count with the prime number theorem.",
  alternates: { canonical: "/studies/primes" },
};
const theorem = katex.renderToString(String.raw`\lim_{x\to\infty}\frac{\pi(x)}{x/\log x}=1`, { displayMode: true });
const hypothesis = katex.renderToString(String.raw`\zeta(s)=0,\quad 0<\Re(s)<1\quad\Longrightarrow\quad\Re(s)=\tfrac12`, { displayMode: true });

export default function Primes() {
  return <article className={styles.page}>
    <header className={styles.hero}>
      <p className="eyebrow"><Link href="/studies">Studies</Link> / Number theory</p>
      <h1>The spacing of primes</h1>
      <p>Two, three, five, seven. The primes grow sparser, yet their spacing keeps surprising us. Move through a million integers and follow the gaps.</p>
    </header>
    <PrimeExplorer />
    <section className={styles.context}>
      <h2>A pattern in the count</h2>
      <p>A prime has exactly two positive divisors, 1 and itself. Let π(<i>x</i>) count the primes up to <i>x</i>. The prime number theorem says that <i>x</i>/log <i>x</i> approaches this count in relative terms. Here log is the natural logarithm.</p>
      <div className={styles.equation} dangerouslySetInnerHTML={{ __html: theorem }} />
      <p>Near a large number <i>x</i>, roughly one in log <i>x</i> integers is prime. Short stretches can still contain clusters or long gaps. Changing the row width moves the visible diagonals because it changes which numbers sit next to each other.</p>
      <details className={styles.details}><summary>Where the Riemann hypothesis enters</summary>
        <p>The Riemann hypothesis concerns the zeros of the Riemann zeta function. It asserts that every zero in the critical strip lies on the line with real part ½.</p>
        <div className={styles.equation} dangerouslySetInnerHTML={{ __html: hypothesis }} />
        <p>Its connection to primes is through the error in smooth approximations to their count. The hypothesis is equivalent to the bound π(<i>x</i>) − Li(<i>x</i>) = O(√<i>x</i> log <i>x</i>), where Li is the logarithmic integral. The chart above uses the simpler prime number theorem approximation <i>x</i>/log <i>x</i>.</p>
        <p>In November 2026, the Lean community repository reports a formalization of proofs of RH and GRH for Dirichlet L-functions. Its stated verification checks compare the theorem statements and allowed axioms, with acceptance by Lean’s kernel and nanoda. This study celebrates that work by exploring the primes themselves.</p>
        <p><a href="https://github.com/leanprover-community/riemann-hypothesis">Lean formalization and verification</a> · <a href="https://math.mit.edu/~drew/grh/">MIT project page</a></p>
      </details>
      <details className={styles.details}><summary>How to read the drawing</summary>
        <p>The sieve of Eratosthenes identifies every prime shown. The window holds 1,600 consecutive integers. Rows read left to right, then down. The spiral starts at its centre and turns counterclockwise. At a starting value of 1, it is an Ulam spiral.</p>
        <p>Gap colours measure the distance from a prime to the next prime, including one beyond the visible window. Twin-prime colouring marks primes with a prime neighbour two units away. Pale points are composite integers or 1. The count chart includes every prime up to the window’s right endpoint. Its plotted count is sampled for display, while the displayed totals are exact.</p>
      </details>
    </section>
  </article>;
}
