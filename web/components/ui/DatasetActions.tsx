"use client";

import { useState } from "react";
import type { SeriesArtifact } from "@/lib/types";
import styles from "./DatasetActions.module.css";

interface DatasetActionsProps {
  series: SeriesArtifact;
}

export function DatasetActions({ series }: DatasetActionsProps) {
  const [copyStatus, setCopyStatus] = useState("Share link");

  const downloadJSON = () => {
    const jsonStr = JSON.stringify(series, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${series.id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadCSV = () => {
    const units = `"${series.provenance.units.replaceAll('"', '""')}"`;
    let csv = "Date,Type,Value,Lower_prediction_bound,Upper_prediction_bound,Units\r\n";
    series.observations.forEach((o) => {
      csv += `${o.date},Observed,${o.value},,,${units}\r\n`;
    });
    if (series.forecast) {
      series.forecast.forEach((f) => {
        csv += `${f.date},Forecast,${f.median},${f.lower},${f.upper},${units}\r\n`;
      });
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${series.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("Copied!");
    } catch {
      setCopyStatus("Copy the address from your browser");
    }
  };

  return (
    <div className={styles.actionsBar}>
      <button
        type="button"
        className={styles.actionBtn}
        onClick={downloadCSV}
        title="Download full series history and forecast as CSV"
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        Download CSV
      </button>

      <button
        type="button"
        className={styles.actionBtn}
        onClick={downloadJSON}
        title="Download full artifact JSON specification"
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
        Download JSON
      </button>

      <button
        type="button"
        className={styles.actionBtn}
        onClick={copyLink}
        title="Copy permalink to clipboard"
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
        <span role="status">{copyStatus}</span>
      </button>
    </div>
  );
}
