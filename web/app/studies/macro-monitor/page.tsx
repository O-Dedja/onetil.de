import type { Metadata } from "next";
import Link from "next/link";
import snapshot from "@/public/studies/macro-monitor/snapshot.json";
import { MACRO_PATH, type MacroSnapshot } from "@/lib/macro-monitor";
import { Monitor } from "./Monitor";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Macro monitor",
  description: "See unusual moves in currencies and rates alongside the latest official readings on prices, jobs, and growth.",
  alternates: { canonical: MACRO_PATH },
};

export default function MacroMonitor() {
  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <p className="eyebrow"><Link href="/studies">Studies</Link> / Economics</p>
        <h1>Macro monitor</h1>
        <p>What moved in markets, and what did the latest economic readings show?</p>
      </header>
      <Monitor initial={snapshot as MacroSnapshot} />
      <details className={styles.method}>
        <summary>How moves and dates are measured</summary>
        <p><strong>Market moves.</strong> Each change compares readings five published observations apart, usually a trading week. The percentile compares its size in either direction against the previous 252 eligible five-observation moves ending at or before the start of the current comparison. P90 corresponds to a move larger than roughly 90% of those past moves. The sign shows direction. An unchanged or delayed series has no percentile rank.</p>
        <p><strong>Economic releases.</strong> These observations arrive on monthly or quarterly schedules. The date describes the period measured. A new reading is marked on the day the monitor first sees that period. The previous reading supplies the change only when the periods are adjacent. Sources can revise history.</p>
        <p><strong>Availability.</strong> The monitor checks the source feeds every six hours and retains the last verified data through failures. Delayed means the latest period is older than the monitor’s allowance for that series. Daily market observations reflect published fixings or closes. Charts and downloads use the source’s published observations and the transformations described beside each series.</p>
        <a href={`${MACRO_PATH}/snapshot.json`} download>Download the monitor snapshot · JSON</a>
      </details>
    </article>
  );
}
