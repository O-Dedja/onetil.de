import { ConceptTerm } from "@/components/ui/ConceptGuide";
import type { Metadata } from 'next';
import Link from 'next/link';
import katex from 'katex';
import { GlassExperiment } from '@/components/studies/GlassExperiment';
import styles from './glass.module.css';

export const metadata: Metadata = {
  title: 'The temperature of a window · Monte Carlo study',
  description: 'Follow a random walk through stained glass. Change the frame, move a probe, and estimate the steady-state temperature one walk at a time.',
  alternates: { canonical: '/studies/stained-glass' },
};

const heatEquation = katex.renderToString(
  String.raw`\Delta T = 0 \qquad T(x)=\mathbb{E}_x\!\left[g(B_\tau)\right]`,
  { displayMode: true },
);

export default function StainedGlassPage() {
  return <article className={styles.page}>
    <header className={styles.header}>
      <p className="eyebrow"><Link href="/studies">Studies</Link> / Monte Carlo simulation</p>
      <h1>The temperature of a window.</h1>
      <p>How warm is the pane once the heat settles? Trace <ConceptTerm id="brownian-motion"/> from a point on the glass. Each walk picks up the temperature where it first hits the frame. Average those readings to estimate the temperature at the starting point.</p>
    </header>
    <GlassExperiment>
      <p>In a uniform pane with insulated faces and no internal heat source, steady temperature obeys <ConceptTerm id="laplace-equation"/>. A point’s temperature equals the average around any circle centered there that fits inside the glass.</p>
      <div className={styles.equation} dangerouslySetInnerHTML={{ __html: heatEquation }}/>
      <p>Here <i>B</i> starts at the probe <i>x</i>, τ is its first hit of the frame, and <i>g</i> is the frame temperature. The equation says to average the temperature at that first hit. A path wandering through the middle of the pane contributes one reading, from its endpoint.</p>
    </GlassExperiment>
  </article>;
}
