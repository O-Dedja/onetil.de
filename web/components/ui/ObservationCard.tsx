import Link from 'next/link';
import {formatValue} from '@/lib/presentation';
import {observationDate,type ObservationSummary} from '@/lib/observations';
import styles from './ObservationCard.module.css';

export function ObservationSparkline({series}:{series:ObservationSummary}) {
  const points=series.preview;
  if (!points.length) return <div className={styles.noChart}>Collecting a complete measured history</div>;
  const min=Math.min(...points.map(p=>p.value)),max=Math.max(...points.map(p=>p.value));
  const start=Date.parse(points[0].date),span=Date.parse(points.at(-1)!.date)-start||1;
  const coords=points.map(p=>[3+(Date.parse(p.date)-start)/span*294,max===min?35:59-(p.value-min)/(max-min)*48]);
  const path=coords.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return <svg className={styles.sparkline} viewBox="0 0 300 70" role="img" aria-label={`${series.title}: observed trend from ${observationDate(points[0].date,series.frequency)} to ${observationDate(points.at(-1)!.date,series.frequency)}. Open series for full data.`}>
    <path d="M3 65H297" stroke="var(--line)" fill="none"/>
    <path d={path} stroke="var(--accent)" strokeWidth="1.7" fill="none" strokeLinejoin="round" strokeLinecap="round"/>
    <circle cx={coords.at(-1)![0]} cy={coords.at(-1)![1]} r="2.5" fill="var(--accent)"/>
  </svg>;
}

export function ObservationState({series}:{series:ObservationSummary}) {
  return <span className={`${styles.state} ${series.state==='delayed'||series.state==='collecting'?styles.waiting:''}`} data-state={series.state}><i aria-hidden="true"/>{series.stateLabel}</span>;
}

export function ObservationCard({series,heading='h3'}:{series:ObservationSummary;heading?:'h2'|'h3'}) {
  const Heading=heading;
  return <article className={styles.card} data-series-id={series.id}>
    <Link href={series.href} className={styles.link} prefetch={false}>
      <div className={styles.top}><span>{series.category}</span><span>{series.frequency}</span></div>
      <Heading>{series.title}<span aria-hidden="true" className={styles.arrow}>→</span></Heading>
      <div className={styles.reading}>{series.latest?<><strong>{formatValue(series.latest.value)}</strong><span>{series.units}</span></>:<strong className={styles.pending}>History in progress</strong>}</div>
      <ObservationSparkline series={series}/>
      <div className={styles.bottom}><time dateTime={series.lastObservation??undefined}>{series.lastObservation?observationDate(series.lastObservation,series.frequency):'No complete observation yet'}</time><ObservationState series={series}/></div>
      <p className={styles.source}>{series.source}</p>
    </Link>
  </article>;
}
