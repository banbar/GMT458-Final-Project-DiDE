// Group reports by creation month in UTC. Do not trust a local clock without an offset.
export function monthOf(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(value))return null;
 const t=new Date(value),day=new Date(value.slice(0,10));
 if(!Number.isFinite(+t)||!Number.isFinite(+day)||day.toISOString().slice(0,10)!==value.slice(0,10))return null;
 if(t.getUTCFullYear()<1900||t.getUTCFullYear()>2100)return null;
 return t.toISOString().slice(0,7);
}
export function read(data){
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features))throw Error('Use a GeoJSON FeatureCollection.');
 if(data.metadata?.location_precision==='aggregation_cell')throw Error('Grid summaries cannot be used as individual reports.');
 if(data.features.length>20000)throw Error('20,000 rows maximum.');
 const rows=[];
 for(const f of data.features){
  const xy=f?.geometry?.coordinates, p=f?.properties, month=monthOf(p?.created_at);
  if(!month||f.type!=='Feature'||f.geometry?.type!=='Point'||!Array.isArray(xy))continue;
  const [x,y]=xy;
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>180||Math.abs(y)>85.05112878)continue;
  const label=s=>typeof s==='string'&&s.trim()?s.trim().slice(0,70):'Unknown';
  rows.push({x,y,month,type:label(p.event_type),zone:label(p.district||p.zone)});
 }
 if(!rows.length)throw Error('No usable points. Check geometry and created_at.');
 return {rows,skipped:data.features.length-rows.length};
}
export function series(rows,unit='month',type=''){
 const key=r=>unit==='year'?r.month.slice(0,4):r.month;
 const keys=rows.map(key).sort(), groups=new Map();
 const d=new Date(keys[0]+'-01'+(unit==='year'?'-01':'')+'T00:00:00Z');
 const stamp=()=>d.toISOString().slice(0,unit==='year'?4:7);
 while(stamp()<=keys.at(-1)){
  groups.set(stamp(),[]);
  d.setUTCMonth(d.getUTCMonth()+(unit==='year'?12:1));
 }
 for(const r of rows)if(!type||type===r.type)groups.get(key(r)).push(r);
 return [...groups].map(([period,items])=>({period,items}));
}
export function compare(now,base){
 const zones=new Map();
 for(const [list,k] of [[now,'current'],[base,'previous']]){
  for(const {zone} of list){
   if(!zones.has(zone))zones.set(zone,{zone,current:0,previous:0});
   zones.get(zone)[k]++;
  }
 }
 const changes=[...zones.values()].map(z=>({...z,delta:z.current-z.previous}))
 .sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.zone.localeCompare(b.zone));
 return {current:now.length,previous:base.length,delta:now.length-base.length,changes};
}
