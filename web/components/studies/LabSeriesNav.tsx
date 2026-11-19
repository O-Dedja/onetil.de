"use client";
import Link from 'next/link';
import {useEffect,useRef} from 'react';
import styles from '@/app/studies/forecast-comparison/page.module.css';

export function LabSeriesNav({labs,active}:{labs:{id:string;name:string;href:string}[];active:string}) {
  const ref=useRef<HTMLElement>(null);
  useEffect(()=>{
    const nav=ref.current;
    const selected=nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if(!nav||!selected) return;
    const bounds=nav.getBoundingClientRect(),item=selected.getBoundingClientRect();
    if(item.right>bounds.right) nav.scrollLeft+=item.right-bounds.right+4;
    else if(item.left<bounds.left) nav.scrollLeft-=bounds.left-item.left+4;
  },[active]);
  return <nav ref={ref} className={styles.labs} aria-label="Forecast lab series">{labs.map(lab=><Link key={lab.id} href={lab.href} aria-current={lab.id===active?'page':undefined}>{lab.name}</Link>)}</nav>;
}
