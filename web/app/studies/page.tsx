import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Studies', description: 'Interactive studies in measurement and simulation.',
  alternates: { canonical: '/studies' },
};

export default function Studies() {
  return <section className={styles.page}>
    <h1>Studies</h1>
    <article>
      <p className="eyebrow">Satellite study · Central Asia</p>
      <h2><Link href="/studies/aral-sea">The shrinking Aral Sea.</Link></h2>
      <p>Follow the shoreline through decades of satellite imagery, and see how the three basins diverged.</p>
    </article>
    <article>
      <p className="eyebrow">Probability study</p>
      <h2><Link href="/studies/paper-city">The Paper City</Link></h2>
      <p>Take a random walk through a fictional city and see why it keeps returning to the square.</p>
    </article>
    <article>
      <p className="eyebrow">Historical observations · Jena, 2015</p>
      <h2><Link href="/studies/eclipse">A shadow in daylight.</Link></h2>
      <p>Compare sunlight measured during a solar eclipse with readings from two nearby days.</p>
    </article>
  </section>;
}
