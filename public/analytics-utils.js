// Aggregation uses the Istanbul calendar dates returned by PostGIS.
function periodCounts(points, unit) {
  const counts = new Map();
  for (const {day} of points) {
    if (!day) continue;
    const date = new Date(day);
    if (unit === 'week') date.setUTCDate(date.getUTCDate() - (date.getUTCDay()+6)%7);
    if (unit === 'month') date.setUTCDate(1);
    const key = date.toISOString().slice(0,10);
    counts.set(key,(counts.get(key)||0)+1);
  }
  if (!counts.size) return [];
  const keys = [...counts.keys()].sort();
  const cursor = new Date(keys[0]), last = new Date(keys.at(-1));
  const result = [];
  while (cursor <= last && result.length < 1000) {
    const key = cursor.toISOString().slice(0,10);
    result.push([key,counts.get(key)||0]);
    if (unit === 'month') cursor.setUTCMonth(cursor.getUTCMonth()+1);
    else cursor.setUTCDate(cursor.getUTCDate()+(unit==='week'?7:1));
  }
  return cursor <= last ? keys.map(k=>[k,counts.get(k)]) : result;
}

// Monotone chain for a local, Ankara-scale display envelope.
function clusterHull(coords) {
  const sorted = [...coords].sort(([x,y],[u,v]) => x-u || y-v);
  function chain(list) {
    const result = [];
    for (const p of list) {
      while (result.length >= 2) {
        const [x,y] = result.at(-2), [u,v] = result.at(-1);
        if ((u-x)*(p[1]-y) > (v-y)*(p[0]-x)) break;
        result.pop();
      }
      result.push(p);
    }
    return result.slice(0,-1);
  }
  return chain(sorted).concat(chain(sorted.reverse()));
}

function eventExport(rows,format) {
  if (format==='geojson') return JSON.stringify({type:'FeatureCollection',
    features:rows.map(({lon,lat,...properties})=>({type:'Feature',properties,
      geometry:{type:'Point',coordinates:[lon,lat]}}))});
  const fields = ['id','type','label','day','active','cluster','lon','lat'];
  function quote(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^\s*[=+@-]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }
  return '\uFEFF'+[fields.join(','),...rows.map(r=>fields.map(k=>quote(r[k])).join(','))].join('\r\n');
}
function periodLabel(day,unit,lang) {
  const options = {timeZone:'UTC',month:'short'};
  if (unit === 'month') options.year='numeric';
  else options.day='numeric';
  return new Intl.DateTimeFormat(lang,options).format(new Date(day));
}

function clipHeatArea(ctx,ring,project) {
  if (ring.length<3) return;
  ctx.beginPath();
  ring.forEach(([lng,lat],i)=>{
    const {x,y}=project([lat,lng]);
    if(i===0) ctx.moveTo(x,y);
    else ctx.lineTo(x,y);
  });
  ctx.closePath();
  ctx.clip();
}

if (typeof module !== 'undefined') module.exports = {periodCounts,clusterHull,eventExport,periodLabel,clipHeatArea};
