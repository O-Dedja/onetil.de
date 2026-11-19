export type ComparisonFrequency='hourly'|'daily'|'monthly';

export function forecastDate(origin:string,step:number,frequency:ComparisonFrequency):string {
  const date=new Date(origin.includes('T')?origin:origin+'T00:00:00Z');
  if (frequency==='hourly') date.setUTCHours(date.getUTCHours()+step);
  else if (frequency==='daily') date.setUTCDate(date.getUTCDate()+step);
  else date.setUTCMonth(date.getUTCMonth()+step);
  return frequency==='hourly'?date.toISOString().replace('.000Z','Z'):date.toISOString().slice(0,10);
}

export function comparisonDate(iso:string,frequency:ComparisonFrequency):string {
  return frequency==='hourly'?iso.replace('T',' ').slice(0,16)+' UTC':frequency==='daily'?iso:iso.slice(0,7);
}
