"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MACRO_PATH, macroDate, macroMove, macroStatus, macroValue, orderMarket, orderRelease,
  type MacroSeries, type MacroSnapshot, type Point } from "@/lib/macro-monitor";
import { MacroChart } from "./MacroChart";
import styles from "./page.module.css";

type View = "markets" | "releases";

function History({ series }: { series: MacroSeries }) {
  const [history, setHistory] = useState<Point[]>(series.preview);
  const [error, setError] = useState(false);
  const csv = `${MACRO_PATH}/${series.id}.csv`;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await fetch(csv, { signal: controller.signal, cache: "no-cache" });
        if (!result.ok) throw new Error("Could not load history");
        const body = await result.text();
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
        const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        if (hex !== series.digest) throw new Error("The snapshot and download differ");
        const points = body.trim().split("\n").slice(1).map(line => {
          const [date, value] = line.split(",");
          return [date, Number(value)] as Point;
        });
        if (!controller.signal.aborted) setHistory(points);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [csv, series.digest]);
  return <>
    <MacroChart key={history.length} series={series} history={history} />
    {error && <p className={styles.note}>Showing the saved preview. The full chart history could not be loaded.</p>}
    <details className={styles.values}>
      <summary>Recent readings</summary>
      <table><thead><tr><th scope="col">Period</th><th scope="col">{series.unit}</th></tr></thead>
        <tbody>{history.slice(-8).reverse().map(([date, value]) => <tr key={date}>
          <th scope="row"><time dateTime={date}>{macroDate(date, series.frequency)}</time></th>
          <td>{macroValue(value, series.precision)}</td>
        </tr>)}</tbody>
      </table>
    </details>
    <div className={styles.sources}><a href={series.sourceUrl}>{series.source}</a><a href={csv} download>Download series · CSV</a></div>
  </>;
}

export function Monitor({ initial }: { initial: MacroSnapshot }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [today, setToday] = useState(initial.checkedOn);
  const [view, setView] = useState<View>("markets");
  const [region, setRegion] = useState("All regions");
  const [selection, setSelection] = useState("");
  const panel = useRef<HTMLElement>(null);
  const filter = useId();
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch(`${MACRO_PATH}/snapshot.json`, { cache: "no-cache", signal: controller.signal });
        if (response.ok) {
          const current: MacroSnapshot = await response.json();
          if (!controller.signal.aborted) setSnapshot(current);
        }
      } catch {
        // Keep the last published snapshot through network outages.
      }
      if (!controller.signal.aborted) setToday(new Date().toISOString().slice(0, 10));
    }
    void refresh();
    const timer = window.setInterval(refresh, 5 * 60 * 1000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);

  const markets = view === "markets";
  const cohort = snapshot.series.filter(series => (series.frequency === "daily") === markets);
  const regions = [...new Set(cohort.map(series => series.region))].sort();
  const selectedRegion = regions.includes(region) ? region : "All regions";
  const rows = cohort.filter(series => selectedRegion === "All regions" || series.region === selectedRegion)
    .sort((a, b) => markets ? orderMarket(a, b, today) : orderRelease(a, b, today));
  const active = rows.find(series => series.id === selection) ?? rows[0];
  const delayed = (Date.parse(today) - Date.parse(snapshot.checkedOn)) / 86_400_000 > 1;

  return (
    <section aria-label="Macro indicators">
      <p className={styles.stamp}>Source checks every six hours · Last successful check <time dateTime={snapshot.checkedOn}>{macroDate(snapshot.checkedOn)}</time></p>
      <div className={styles.toolbar}>
        <div className={styles.views} role="group" aria-label="Indicator view">
          {([["markets", "Market moves"], ["releases", "Economic releases"]] as const).map(([id, label]) =>
            <button type="button" key={id} aria-pressed={view === id} onClick={() => {
              if (id === view) return;
              setView(id);
              setRegion("All regions");
              setSelection("");
            }}>{label}</button>
          )}
        </div>
        <div className={styles.filter}>
          <label className="visually-hidden" htmlFor={filter}>Region</label>
          <select id={filter} value={selectedRegion} onChange={event => setRegion(event.currentTarget.value)}>
            <option>All regions</option>{regions.map(name => <option key={name}>{name}</option>)}
          </select>
        </div>
      </div>
      {delayed && <p role="status" className={styles.lag}>The monitor’s last successful source check was {macroDate(snapshot.checkedOn)}.</p>}
      <div className={styles.board}>
        <section className={styles.list} aria-labelledby="macro-list">
          <h2 id="macro-list">{markets ? "Most unusual moves" : "Latest reported periods"}</h2>
          <p className={styles.note}>{markets ? "Moves five readings apart, ranked against each series’ own history."
            : "New readings seen today appear first. Other entries follow their reference period."}</p>
          <ol>{rows.map(series => {
            const status = macroStatus(series, today);
            const ranked = markets && !status && series.percentile !== null;
            return <li key={series.id}>
              <button type="button" aria-pressed={active.id === series.id} onClick={() => {
                setSelection(series.id);
                if (matchMedia("(max-width: 800px)").matches) panel.current?.focus();
              }}>
                <span className={styles.name}>{series.name}</span>
                <span className={styles.move} data-sign={Math.sign(series.change ?? 0)}>{macroMove(series)}</span>
                <span className={styles.rowMeta}><time dateTime={series.date}>{macroDate(series.date, series.frequency)}</time>
                  {status && <span data-status={status}>{status}</span>}</span>
                {ranked && <span className={styles.rank}>P{Math.round(series.percentile!)}</span>}
              </button>
            </li>;
          })}</ol>
        </section>
        <section className={styles.detail} ref={panel} tabIndex={-1} aria-labelledby="macro-series">
          <div className={styles.detailHead}>
            <div><p className={styles.kicker}>{active.region} · {active.frequency}</p><h2 id="macro-series">{active.name}</h2></div>
            <a href="#macro-list" className={styles.back}>↑ Indicators</a>
          </div>
          <p className={styles.summary}>{active.note}</p>
          <div className={styles.latest}>
            <div><strong>{macroValue(active.value, active.precision)}</strong><span>{active.unit}</span></div>
            <p>Latest reading · <time dateTime={active.date}>{macroDate(active.date, active.frequency)}</time></p>
          </div>
          <p className={styles.note}>{active.earlier ? `${macroMove(active)} since ${macroDate(active.earlier, active.frequency)}.`
            : "Change unavailable across the latest periods."} {markets && !macroStatus(active, today) && active.percentile !== null &&
              `Move size ranks at P${Math.round(active.percentile)} against the prior 252 comparisons.`}</p>
          {macroStatus(active, today) === "Delayed" && <p className={styles.lag}>Latest reading is outside the monitor’s usual publication window.</p>}
          {active.inputDate > active.date && <p className={styles.lag}>The source has a newer price index for {macroDate(active.inputDate, active.frequency)}.
            Its annual change needs the reading from the same month a year earlier.</p>}
          {!active.sourceOk && <p className={styles.lag}>Source check failed. Showing the last verified reading.</p>}
          <History key={`${active.id}:${active.digest}`} series={active} />
          <p className={styles.checked}>Last successful source check <time dateTime={active.checkedOn}>{macroDate(active.checkedOn)}</time>
            {active.firstSeenOn && active.frequency !== "daily" && <> · Latest period first seen <time dateTime={active.firstSeenOn}>{macroDate(active.firstSeenOn)}</time></>}</p>
        </section>
      </div>
    </section>
  );
}
