"use client";
import {useEffect,useState} from "react";
import type {Publication} from "./ForecastLabLoader";
import styles from "@/app/studies/forecast-comparison/page.module.css";
export function PublicationNotice({initial,artifactUrl}:{initial?:Publication|null;artifactUrl:string}) {
  const [report,setReport]=useState(initial);
  useEffect(()=>{
    let disposed=false;
    const refresh=async()=>{
      try {
        const response=await fetch(`${artifactUrl.replace('.json','-status.json')}?t=${Date.now()}`,{cache:"no-store",signal:AbortSignal.timeout(15000)});
        if (response.ok) {const next:Publication=await response.json();if (!disposed) setReport(next);}
      } catch { /* Existing forecast and known publication status remain visible. */ }
    };
    void refresh();const timer=setInterval(()=>void refresh(),5*60*1000);
    return ()=>{disposed=true;clearInterval(timer);};
  },[artifactUrl]);
  if (!report || report.condition==='ok') return null;
  return <aside className={styles.publication} role="status"><strong>Publication status · </strong>{report.message}
    {report.lastAvailableDate && <> Last available complete {report.frequency==="hourly"?"hour (UTC)":"day"}: <strong>{report.lastAvailableDate}</strong>.</>}
    {report.historyCount !== undefined && report.historyCount !== null && <> Consecutive observations collected: {report.historyCount}.</>}
  </aside>;
}
