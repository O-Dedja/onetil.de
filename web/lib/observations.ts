export type ObservationSummary = {
  id:string; title:string; description:string; category:string; href:string;
  kind:string; frequency:string; units:string; source:string; geography:string;
  checkedAt:string|null; lastObservation:string|null;
  latest:{date:string;value:number}|null; firstObservation:string|null;
  minimumHistory:number;observationCount:number; state:string; stateLabel:string; statusMessage:string;
  forecastCount:number; preview:{date:string;value:number}[];
};

export function shortDate(iso:string):string {
  return new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(iso));
}

export function observationDate(iso:string,frequency:string):string {
  if (frequency==='hourly') return shortDate(iso)+' · '+new Date(iso).toISOString().slice(11,16)+' UTC';
  if (frequency==='annual') return `AD ${Number(iso.slice(0,4))}`;
  if (frequency==='monthly') return new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(iso));
  return shortDate(iso);
}
