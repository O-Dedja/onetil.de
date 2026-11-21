import { geoEqualEarth, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import atlas from '@/lib/geography/countries-110m.json';
import { formatValue, type Economy, type Series } from '@/lib/economic-atlas';
import css from '@/app/studies/economic-atlas/page.module.css';

const topology = atlas as unknown as Topology<{countries: GeometryCollection<{name:string}>}>;
const features = feature(topology,topology.objects.countries).features.filter(f => f.id !== '010');
const projection = geoEqualEarth().scale(133).translate([360,210]);
const draw = geoPath(projection);
const shapes = features.map(f => ({id:String(f.id ?? f.properties.name), name:f.properties.name, d:draw(f) ?? ''}));
const colors = ['var(--bin0)','var(--bin1)','var(--bin2)','var(--bin3)','var(--bin4)'];

type Props = {
  economies: Economy[]; series: Record<string,Series>; period:string; breaks:number[];
  selected:string; choose:(id:string) => void;
};
export function AtlasMap({economies,series,period,breaks,selected,choose}:Props) {
  const byShape = new Map(economies.map(e=>[e.mapId,e]));
  const selectedShape = economies.find(e=>e.id===selected)?.mapId;
  const legend = ['< '+breaks[0], ...breaks.slice(1).map((end,i)=>breaks[i]+'–<'+end), '≥ '+breaks[3]];
  return <figure className={css.map}>
    <svg viewBox="0 0 720 350" role="group" aria-label="Economic indicator by country. The economy selector and observations table provide keyboard access.">
      {shapes.map(s => {
        const e = byShape.get(s.id);
        const v = e ? series[e.id]?.[period] : undefined;
        const fill = v === undefined ? 'var(--absent)' : colors[breaks.filter(t=>v>=t).length];
        return <path key={s.id} d={s.d} fill={fill} data-economy={e?.id} className={css.country}
          onClick={e ? ()=>choose(e.id) : undefined}>
          <title>{`${e?.name ?? s.name} · ${v === undefined ? 'No reading' : formatValue(v)+'%'}`}</title>
        </path>;
      })}
      {shapes.filter(s=>s.id===selectedShape).map(s=><path key={s.id} d={s.d} className={css.selected} />)}
    </svg>
    <figcaption aria-label="Map legend in percent">{legend.map((l,i)=><span key={l}><i style={{background:colors[i]}}/>{l}%</span>)}<span><i style={{background:'var(--absent)'}}/>No reading</span></figcaption>
  </figure>;
}
