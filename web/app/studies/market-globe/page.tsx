import Link from 'next/link';
import type {Metadata} from 'next';
import {MarketGlobe} from '@/components/studies/MarketGlobe';
import snapshot from '@/public/studies/market-closes.json';
import css from './page.module.css';

export const metadata: Metadata = {
  title: 'The market globe',
  description: 'Explore local equity benchmarks around the world, their latest completed sessions and related reporting.',
  alternates: {canonical: '/studies/market-globe'},
};

export default function MarketGlobePage() {
  return <article className={css.page}>
    <header className={css.hero}>
      <p className="eyebrow"><Link href="/studies">Studies</Link> / Equity markets</p>
      <h1>The market globe.</h1>
      <p>Where did shares rise or fall? Select a country to see its benchmark’s latest closing move and the reporting around it.</p>
    </header>
    <MarketGlobe initial={snapshot}/>
    <details className={css.disclosure}>
      <summary>Sources and reading the globe</summary>
      <p>Each colored country follows one local equity index. Its move is the percentage change between the two published closes shown. Index construction and dividend treatment vary. The map compares each benchmark with its own previous observation.</p>
      <p>Trading dates follow exchange clocks. Today’s bar becomes eligible one hour after the provider’s scheduled close. Weekends, holidays and publication delays can leave different dates on the map. Gray covers untracked markets, failed checks, prices older than four local calendar days, and source checks older than 48 hours.</p>
      <p>Yahoo Finance supplies the daily index levels. Google News RSS supplies up to two related headlines from distinct publishers in the last five days. Their publication times can fall after the trading session. The original publishers report the stories.</p>
      <p className={css.sources}><a href="/studies/market-closes.json" download>Download closes and sources · JSON</a><a href="https://www.naturalearthdata.com/">Geography · Natural Earth</a></p>
    </details>
  </article>;
}
