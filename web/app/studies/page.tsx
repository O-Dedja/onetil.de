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
      <p className="eyebrow">Macroeconomics</p>
      <h2><Link href="/studies/economic-atlas">The economic atlas.</Link></h2>
      <p>Compare inflation, GDP growth, unemployment and central bank rates across economies and over time.</p>
    </article>
    <article>
      <p className="eyebrow">Equity markets · Closing sessions</p>
      <h2><Link href="/studies/market-globe">The market globe.</Link></h2>
      <p>Turn the globe to compare local equity benchmarks and read the reporting from each market.</p>
    </article>
    <article>
      <p className="eyebrow">Monte Carlo simulation</p>
      <h2><Link href="/studies/stained-glass">The temperature of a window.</Link></h2>
      <p>Trace random walks through stained glass and recover the temperature inside the pane.</p>
    </article>
    <article>
      <p className="eyebrow">Historical observations · Jena, 2015</p>
      <h2><Link href="/studies/eclipse">A shadow in daylight.</Link></h2>
      <p>Compare sunlight measured during a solar eclipse with readings from two nearby days.</p>
    </article>
  </section>;
}
