import type { Metadata } from 'next';
import Link from 'next/link';
import { EconomicAtlas } from '@/components/studies/EconomicAtlas';
import css from './page.module.css';

export const metadata: Metadata = {
  title: 'The economic atlas',
  description: 'Compare inflation, growth, unemployment and policy rates across economies using published observations.',
  alternates: { canonical: '/studies/economic-atlas' },
};

export default function EconomicAtlasPage() {
  return <article className={css.page}>
    <header className={css.hero}>
      <p className="eyebrow"><Link href="/studies">Studies</Link> / Macroeconomics</p>
      <h1>The economic atlas.</h1>
      <p>Explore how prices, output, jobs and interest rates are changing around the world. Choose an indicator, then select an economy to see its history.</p>
    </header>
    <EconomicAtlas/>
    <details className={css.method}>
      <summary>Sources and reading the atlas</summary>
      <p>The map compares observations from the same month or year. It opens on the latest period with readings for at least 60% of the economies covered by that indicator. Later periods may have fewer readings. Gray marks missing data or economies outside this study’s coverage.</p>
      <p>Monthly inflation and end-of-month policy rates come from the Bank for International Settlements. Annual real GDP growth and modeled unemployment estimates come from the World Bank. The site checks the sources daily. Each source publishes on its own schedule and may revise past values.</p>
      <p>Colors show the level of each indicator in percent. The comparison chart uses one shared scale and leaves gaps where observations are missing.</p>
      <a href="/studies/economic-indicators.json" download>Download published observations · JSON</a>
    </details>
  </article>;
}
