"use client";

import { useEffect, useRef, useState } from "react";
import type { Data } from "plotly.js";
import styles from "./ForecastComparison.module.css";

type Point = { date: string; value: number };
export type PlotForecast = { id: string; name: string; color: string; dash: string; quantiles: number[][] };
export function ForecastPlot({ observations, origin, dates, forecasts, units, frequency="daily", label="Electricity demand" }: {
  frequency?: "hourly"|"daily"|"monthly"; label?: string; observations: Point[]; origin: string; dates: string[]; forecasts: PlotForecast[]; units: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const plotly = useRef<typeof import("plotly.js") | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { const element = container.current; return () => { if (element) plotly.current?.purge(element); }; }, []);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let observer: ResizeObserver | undefined;
    const draw = async () => {
      try {
        const plotlyModule = await import("plotly.js-basic-dist-min");
        const Plotly = plotlyModule.default ?? plotlyModule;
        if (disposed) return;
        plotly.current = Plotly;
        const css = getComputedStyle(document.documentElement);
        const ink = css.getPropertyValue("--ink").trim() || "#15181c";
        const line = css.getPropertyValue("--line").trim() || "#dcdbd4";
        const precision=units.startsWith("m ")?3:units==="pageviews"?0:1;
        const traces: Data[] = [];
        for (const model of forecasts) {
          const fill = `rgba(${parseInt(model.color.slice(1,3),16)},${parseInt(model.color.slice(3,5),16)},${parseInt(model.color.slice(5,7),16)},0.12)`;
          traces.push({ type: "scatter", mode: "lines", x: dates, y: model.quantiles.map(q => q[0]),
            line: { width: 0 }, legendgroup: model.id, showlegend: false, hoverinfo: "skip" });
          traces.push({ type: "scatter", mode: "lines", x: dates, y: model.quantiles.map(q => q[2]),
            fill: "tonexty", fillcolor: fill, line: { width: 0 }, legendgroup: model.id, showlegend: false, hoverinfo: "skip" });
          traces.push({ type: "scatter", mode: "lines+markers", name: model.name, x: dates,
            y: model.quantiles.map(q => q[1]), customdata: model.quantiles.map(q => [q[0],q[2]]),
            line: { color: model.color, width: 2, dash: model.dash === "" ? "solid" : model.id === "timestral" ? "dot" : model.id === "autoarima" ? "dashdot" : "dash" },
            marker: {size:3}, legendgroup: model.id, showlegend: false,
            hovertemplate: `${model.name}: %{y:.${precision}f} ${units}<br>80% interval: %{customdata[0]:.${precision}f}–%{customdata[1]:.${precision}f}<extra></extra>` });
        }
        traces.push({ type: "scatter", mode: "lines", name: "Observed", x: observations.map(p => p.date),
          y: observations.map(p => p.value), line: {color:ink,width:2}, showlegend:false,
          hovertemplate: `Observed: %{y:.${precision}f} ${units}<extra></extra>` });
        const start = observations.filter(p=>p.date<=origin).slice(frequency==="hourly"?-168:-90)[0]?.date ?? observations[0].date;
        await Plotly.react(element, traces, {
          autosize:true, height:400, margin:{l:60,r:15,t:18,b:48}, paper_bgcolor:"transparent",plot_bgcolor:"transparent",
          font:{family:"IBM Plex Sans, sans-serif",color:ink,size:12},
          hoverlabel:{bgcolor:css.getPropertyValue("--paper-raised").trim(),bordercolor:line,font:{color:ink}},
          modebar:{bgcolor:"transparent",color:ink,activecolor:ink}, hovermode:"x unified", dragmode:"zoom",
          uirevision:origin, xaxis:{type:"date",range:[start,dates.at(-1)!],gridcolor:line,rangeslider:{visible:true,thickness:.1},
            hoverformat:frequency==="hourly"?"%d %b %Y, %H:%M UTC":undefined, rangeselector:{buttons:frequency==="hourly"?[{count:1,label:"1d",step:"day",stepmode:"backward"},{count:7,label:"7d",step:"day",stepmode:"backward"},{step:"all",label:"All"}]:[{count:1,label:"1m",step:"month",stepmode:"backward"},{count:3,label:"3m",step:"month",stepmode:"backward"},{step:"all",label:"All"}],bgcolor:css.getPropertyValue("--paper-raised").trim(),activecolor:line}},
          yaxis:{title:{text:units},gridcolor:line,zeroline:false,fixedrange:false},
          shapes:[{type:"line",xref:"x",x0:origin,x1:origin,yref:"paper",y0:0,y1:1,line:{color:ink,width:1,dash:"dot"}}],
        }, {responsive:true,scrollZoom:true,displaylogo:false,displayModeBar:true,modeBarButtonsToRemove:["select2d","lasso2d"],toImageButtonOptions:{filename:"onetil-forecast-comparison",scale:2}});
        if (disposed) return;
        setError(false);
        element.dataset.ready = "true";
        observer?.disconnect();
        observer = new ResizeObserver(() => { if (!disposed) void Plotly.Plots.resize(element); });
        observer.observe(element);
      } catch { if (!disposed) setError(true); }
    };
    void draw();
    window.addEventListener("onetil-theme-change",draw);
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change",draw);
    return () => { disposed=true; observer?.disconnect(); window.removeEventListener("onetil-theme-change",draw); media.removeEventListener("change",draw); };
  }, [observations, origin, dates, forecasts, units,frequency]);
  return <div>
    <div className={styles.plot} ref={container} role="region" aria-label={`${label}: interactive forecast chart`} data-testid="forecast-plot"/>
    {error && <p role="alert">The interactive chart could not load. Forecast values remain available in the table below.</p>}
    <p className={styles.caption}>Drag to zoom · scroll or pinch to magnify · choose Pan to move · double-click or use Reset axes to restore · hover for values and intervals</p>
  </div>;
}
