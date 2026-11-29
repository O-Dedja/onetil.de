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
      <p className="eyebrow">Number theory</p>
      <h2><Link href="/studies/primes">The spacing of primes</Link></h2>
      <p>Explore a million integers, trace prime gaps, and turn the number line into a spiral.</p>
    </article>
    <article>
      <p className="eyebrow">Economics</p>
      <h2><Link href="/studies/macro-monitor">Macro monitor</Link></h2>
      <p>See which markets moved unusually far and what the latest observations show about prices, jobs, and growth.</p>
    </article>
    <article>
      <p className="eyebrow">Satellite study · Central Asia</p>
      <h2><Link href="/studies/aral-sea">The shrinking Aral Sea.</Link></h2>
      <p>Follow the shoreline through decades of satellite imagery, and see how the three basins diverged.</p>
    </article>
    <article>
      <p className="eyebrow">Probability study</p>
      <h2><Link href="/studies/little-prince">The Little Prince and the Well</Link></h2>
      <p>Follow a random walk through the desert and discover why the Little Prince keeps returning to the well.</p>
    </article>
    <article>
      <p className="eyebrow">Historical observations · Jena, 2015</p>
      <h2><Link href="/studies/eclipse">A shadow in daylight.</Link></h2>
      <p>Compare sunlight measured during a solar eclipse with readings from two nearby days.</p>
    </article>
  </section>;
}
