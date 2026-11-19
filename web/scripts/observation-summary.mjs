// Only this build step reads complete artifacts. Browse pages receive small,
// measured previews, never model tensors, historical fits or full histories.
const categories={sunspots:'Sun & space','co2-mauna-loa':'Atmosphere','nile-water-level':'Water','rhine-kaub-water-level':'Water','germany-electricity-demand':'Energy',demand:'Energy',wind:'Energy',bitcoin:'Markets',stackoverflow:'Technology','arctic-ice':'Climate','hong-kong':'Travel','nyc-noise':'Urban life',wikipedia:'Internet','san-francisco':'Ocean'};
const shortUnits={'sunspot number (Wolf number)':'sunspots','ppm (dry-air mole fraction)':'ppm','terawatt-hours (TWh)':'TWh','water level (dataset units)':'dataset units'};
const zones={sunspots:'UTC','rhine-kaub-water-level':'Europe/Berlin'};
function yesterday(now,zone) {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part=key=>parts.find(p=>p.type===key).value;
  return new Date(Date.UTC(+part('year'),+part('month')-1,+part('day')-1)).toISOString().slice(0,10);
}
export function observationSummary(data,{id=data.id,profile=null,publication=null,now=new Date()}={}) {
  const points=data.observations;
  const source=data.provenance??data.source;
  const archive=data.id==='nile-water-level';
  const frequency=profile?(profile.frequency??'daily'):source.frequency;
  const last=points.at(-1)??null;
  const lastObservation=last?.date??publication?.lastAvailableDate??null;
  const pending=profile&&data.status!=='ready';
  const checkedAt=publication?.checkedAt??source.retrievedAt??null;
  let state=archive?'archive':['daily','hourly'].includes(frequency)?'current':'published';
  if (frequency==='hourly'&&(!lastObservation||Date.parse(lastObservation)<Math.floor(now.getTime()/3600000)*3600000-3600000)) state='delayed';
  if (frequency==='daily'&&(!lastObservation||lastObservation<yesterday(now,profile?.timeZone??zones[id]??'UTC'))) state='delayed';
  if (publication&&publication.condition!=='ok'&&publication.condition!=='pending') state='delayed';
  if (pending) state='collecting';
  let stateLabel=state==='collecting'?'Collecting history':state==='archive'?'Historical archive':state==='delayed'?'Publication lag':state==='current'?(frequency==='hourly'?'Latest complete hour':'Latest complete day'):'Monthly record';
  if (publication?.condition==='failed') stateLabel='Source check failed';
  if (publication?.condition==='model-failed') stateLabel='Forecast update failed';
  const recent=points.slice(frequency==='hourly'?-168:frequency==='daily'?-90:frequency==='monthly'?-60:-80);
  // Evenly select genuine readings; no interpolation or fabricated observations.
  const preview=recent.length<=48?recent:Array.from({length:48},(_,i)=>recent[Math.round(i*(recent.length-1)/47)]);
  return {
    id,title:profile?.name??data.title,description:profile?.intro??data.summary,
    category:categories[profile?id.replace(/^lab-/, ''):id]??'Other phenomena',
    href:profile?.href??`/data/${id}`,kind:profile?'comparison':'series',
    frequency,units:shortUnits[source.units]??source.units,source:profile?.sourceName??source.source,
    geography:source.geography??'',checkedAt,lastObservation,latest:last,firstObservation:points[0]?.date??null,
    observationCount:points.length||publication?.historyCount||0,minimumHistory:profile?512+6*(profile.horizon??28)+(frequency==='hourly'?24:0):0,state,
    stateLabel,
    statusMessage:publication?.message??'',
    forecastCount:profile?(pending?0:data.models.length):data.forecast?.length?1:0,
    preview,
  };
}
