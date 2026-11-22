import type { Metadata } from "next";
import raw from "../../public/events/record.json";
import { EventDesk } from "./EventDesk";
import { topicIds, type EventRecord, type PublishedQuestion } from "@/lib/event-forecasts";

export const metadata: Metadata = {
  title: "Event forecasts",
  description: "Follow the next U.S. economic releases. Compare prediction-market prices with evidence from past releases, then check both against the outcome.",
  alternates: { canonical: "/events" },
};

export default function Events() {
  const record = raw as unknown as EventRecord;
  const newest: PublishedQuestion[] = [];
  for (const topic of topicIds) {
    const q = record.questions.filter(q => q.topic === topic).sort((a, b) => b.period.localeCompare(a.period))[0];
    if (!q) continue;
    const { ticker, period, close, strike, rule, additionalRules, settlement, latest } = q;
    const { probability, matches, count, available, origin, recent, signalDate, signalValue } = latest.evidence;
    newest.push({ topic, ticker, period, close, strike, rule, additionalRules, settlement,
      latest: { ...latest, evidence: { probability, matches, count, available, origin, recent, signalDate, signalValue } } });
  }
  const rows = record.questions.map(({ topic, ticker, period, strike, settlement, first }) => ({
    topic, ticker, period, strike, settlement, at: first.at, market: first.market, combined: first.combined,
  })).sort((a, b) => b.at.localeCompare(a.at));
  return <EventDesk questions={newest} rows={rows} checks={record.checks} marketWeight={record.marketWeight} />;
}
