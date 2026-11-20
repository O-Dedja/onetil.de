import type { Metadata } from 'next';
import Link from 'next/link';
import { GlassExperiment } from '@/components/studies/GlassExperiment';
import styles from './glass.module.css';

export const metadata: Metadata = {
  title: 'The temperature of a window · Monte Carlo study',
  description: 'Follow a random walk through stained glass. Change the frame, move a probe, and estimate the steady-state temperature one walk at a time.',
  alternates: { canonical: '/studies/stained-glass' },
};

export default function StainedGlassPage() {
  return <article className={styles.page}>
    <header className={styles.header}>
      <p className="eyebrow"><Link href="/studies">Studies</Link> / Monte Carlo simulation</p>
      <h1>The temperature of a window.</h1>
      <p>Half the frame is warm. Half is cool. How warm is the glass between them? Start a random walk inside the pane and record the temperature where it reaches the frame. Average enough walks and the answer comes into focus.</p>
    </header>
    <GlassExperiment/>
  </article>;
}
