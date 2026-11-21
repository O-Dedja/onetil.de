"use client";
import { ConceptTerm } from "@/components/ui/ConceptGuide";
import {useEffect,useState} from "react";
import {hasLabModels} from "@/lib/lab-models";
import {ForecastComparison,type Comparison} from "./ForecastComparison";

export type Publication = {condition:string;frequency?:string;checkedAt?:string|null;lastAvailableDate?:string|null;requiredDate?:string|null;message?:string;historyCount?:number|null};
export type LabSummary = {
  publication?:Publication|null;
  frequency?:"hourly"|"daily";horizon?:number;minimumHistory?:number;
  seriesId:string;title:string;status:string;generatedAt:string|null;lastObservation:string|null;artifactUrl:string;
  source:Comparison["source"];
};
export function ForecastLabLoader({summary}:{summary:LabSummary}) {
  const [data,setData]=useState<Comparison|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if (data) return;
    let disposed=false;
    let controller:AbortController | undefined;
    const load=async()=>{
      controller=new AbortController();
      const timeout=setTimeout(()=>controller?.abort(),15000);
      try {
        const response=await fetch(`${summary.artifactUrl}?t=${Date.now()}`,{cache:"no-store",signal:controller.signal});
        if (!response.ok) throw new Error("Data unavailable");
        const next:Comparison=await response.json();
        if (disposed) return;
        if (next.status !== "ready") return;
        if ((next.seriesId && next.seriesId!==summary.seriesId) || !hasLabModels(next.models) || !next.observations?.length || !next.checkpoints?.length) throw new Error("Incomplete comparison");
        setData(next);setError(false);
      } catch { if (!disposed) setError(true); }
      finally {clearTimeout(timeout);}
    };
    void load();
    const timer=setInterval(()=>void load(),60000);
    return ()=>{disposed=true;clearInterval(timer);controller?.abort();};
  },[summary.artifactUrl,summary.seriesId,data]);
  if (data) return <ForecastComparison data={data} artifactUrl={summary.artifactUrl}/>;
  return <section aria-label="Comparison data">
    <p>Last observation: {summary.lastObservation ?? "Pending"} · Units: {summary.source.units}</p>
    <p><ConceptTerm id="chronos-2"/> · <ConceptTerm id="timesfm-2.5"/> · <ConceptTerm id="timestral"/> · <ConceptTerm id="autoarima"/> (fitted)</p>
    <p role="status">{error ? "Comparison data could not load. Retrying automatically." : summary.status==="pending" ? `Forecasts will appear after ${summary.minimumHistory??680} consecutive complete ${summary.frequency??"daily"} observations have been verified and all four models have finished. Source collection resumes automatically; see the publication status above.` : "Loading observed history and genuine model forecasts…"}</p>
    <a href={summary.artifactUrl} download>Download observations, forecasts &amp; provenance ↓</a>
  </section>;
}
