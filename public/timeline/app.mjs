import {read,series,compare} from './time.mjs';
const el=id=>document.getElementById(id);
const text=(id,value)=>el(id).textContent=value;
const label=p=>p.length===4?p:new Date(p+'-01T00:00:00Z').toLocaleString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const signed=x=>x>0?'+'+x:String(x);
const map=L.map('map',{preferCanvas:true,zoomSnap:0.25,minZoom:1,maxZoom:18}).setView([39.92,32.82],11);
L.control.scale({imperial:false}).addTo(map);
const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:19});
streets.on('tileerror',()=>{text('hint','Street tiles unavailable. The event layers still work.')});
el('osm').onchange=()=>el('osm').checked?streets.addTo(map):streets.remove();
const markers=L.layerGroup().addTo(map);
let heat,rows=[],groups=[],idx=0,timer=null,demo=false;
const latlng=r=>[r.y,r.x];
function fit(){if(rows.length)map.fitBounds(rows.map(latlng),{padding:[32,38],maxZoom:15})}
el('fit').onclick=fit;
function stop(){clearInterval(timer);timer=null;text('play','▶ Play')}
function render(){
 const now=groups[idx];if(!now)return;
 const ref=groups[el('base').value==='-1'?idx-1:+el('base').value]||{period:'',items:[]};
 const s=compare(now.items,ref.items);
 for(const key of ['current','previous'])text(key,s[key]);
 const valid=!!ref.period;
 if(!valid)text('previous','—');
 text('change',valid?signed(s.delta):'—');
 el('change').className=valid?(s.delta>0?'up':s.delta<0?'down':''):'';
 text('period',label(now.period)); text('when',label(now.period)+' · '+s.current+' reports');
 el('slider').value=idx;
 el('back').disabled=idx===0;el('next').disabled=idx===groups.length-1;
 markers.clearLayers();if(heat){heat.remove();heat=null}
 if(el('heat').checked&&s.current)heat=L.heatLayer(now.items.map(r=>[r.y,r.x,0.65]),{maxZoom:10,radius:32,blur:26,minOpacity:0.22,gradient:{0.1:'#299abe',0.4:'#46dcb2',0.65:'#ffd869',1:'#fc573c'}}).addTo(map);
 for(const [period,active] of [[ref,false],[now,true]]){
  if(active&&!el('dots').checked)continue;
  for(const r of period.items){
   const node=document.createElement('span');node.textContent=label(period.period)+' · '+r.type+' · '+r.zone;
   L.circleMarker(latlng(r),{radius:active?5:7,color:active?'#fff':'#ffb458',weight:active?1.4:2,fillColor:active?'#00987c':'#efa950',fillOpacity:active?1:0.09}).bindTooltip(node).addTo(markers);
  }
 }
 if(demo)for(const [name,y,x] of [['West',39.93,32.72],['North',39.99,32.82],['Centre',39.92,32.85],['East',39.91,32.94],['South',39.85,32.81]]){
   L.marker([y,x],{interactive:false,icon:L.divIcon({className:'place',html:'<span>'+name+'</span>',iconAnchor:[24,13]})}).addTo(markers);
 }
 const table=el('zones');table.replaceChildren();
 for(const z of s.changes.slice(0,50)){
  const tr=table.insertRow();
  for(const v of [z.zone,valid?z.previous:'—',z.current,valid?signed(z.delta):'—'])tr.insertCell().textContent=v;
  tr.lastChild.className=valid?(z.delta>0?'up':z.delta<0?'down':''):'';
 }
 const top=s.changes[0];
 text('insight',!valid?'Choose another reference or move forward.':!top?'No reports in either period.':!top.delta?'Counts are unchanged.':top.zone==='Unknown'?'Area label missing for some reports.':top.zone+' shows the largest absolute change ('+signed(top.delta)+').');
 for(const [i,b] of [...el('bars').children].entries())b.className=i===idx?'active':groups[i]===ref?'ref':'';
}
function change(n){idx=n;render()}
function group(){
 stop();groups=series(rows,el('unit').value,el('type').value);
 const base=el('base');base.replaceChildren(new Option('Previous period','-1'));
 const bars=el('bars');bars.replaceChildren();
 const max=Math.max(1,...groups.map(g=>g.items.length));
 for(const [i,g] of groups.entries()){
  base.add(new Option(label(g.period),i));
  const b=document.createElement('button');b.title=label(g.period)+' · '+g.items.length;
  b.setAttribute('aria-label',b.title);b.style.height=Math.max(3,100*g.items.length/max)+'%';
  b.onclick=()=>{stop();change(i)};bars.append(b);
 }
 el('slider').max=groups.length-1;el('play').disabled=groups.length<2;
 el('limits').replaceChildren(...[groups[0],groups.at(-1)].map(g=>{const t=document.createElement('span');t.textContent=label(g.period);return t}));
 change(groups.length-1);
}
function load(data,isSample){
 const result=read(data);
 rows=result.rows;demo=isSample;
 if(!demo){streets.remove();el('osm').checked=false}
 el('info').className='';text('info',(demo?'Ankara · Synthetic sample':'Local file')+' · '+rows.length+' reports · '+result.skipped+' skipped · UTC');
 el('type').replaceChildren(new Option('All events',''));
 for(const t of [...new Set(rows.map(r=>r.type))].sort())el('type').add(new Option(t,t));
 el('unit').value='month';fit();group();
}
function fail(e){stop();el('info').className='error';text('info',(e instanceof SyntaxError?'Invalid JSON.':e.message)+' Previous view retained.')}
async function sample(){try{load(await (await fetch('./demo.geojson')).json(),true)}catch(e){fail(e)}}
el('sample').onclick=sample;el('load').onclick=()=>el('file').click();
el('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>5242880)throw Error('File exceeds 5 MiB.');load(JSON.parse(await f.text()),false)}
 catch(err){fail(err)}finally{e.target.value=''}
};
for(const id of ['unit','type'])el(id).onchange=()=>{if(rows.length)group()};
for(const id of ['base','heat','dots'])el(id).onchange=render;
el('slider').oninput=()=>{stop();change(+el('slider').value)};
el('back').onclick=()=>{stop();change(Math.max(0,idx-1))};
el('next').onclick=()=>{stop();change(Math.min(groups.length-1,idx+1))};
function play(){
 stop();if(idx===groups.length-1)change(0);text('play','Ⅱ Pause');
 timer=setInterval(()=>{change(idx+1);if(idx===groups.length-1)stop()},+el('speed').value);
}
el('play').onclick=()=>timer?stop():play();
el('speed').onchange=()=>{if(timer)play()};
function download(name,body,type){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([body],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
el('csv').onclick=()=>download('trend.csv',['period,count',...groups.map(g=>g.period+','+g.items.length)].join('\r\n'),'text/csv');
el('gps').onclick=()=>{
 el('save').hidden=true;
 if(!window.isSecureContext||!navigator.geolocation)return text('fix','Use HTTPS or localhost.');
 const type=el('kind').value;
 text('fix','Waiting for permission…');el('gps').disabled=true;
 navigator.geolocation.getCurrentPosition(({coords})=>{
  el('gps').disabled=false;
  const point={type:'Feature',geometry:{type:'Point',coordinates:[coords.longitude,coords.latitude]},properties:{created_at:new Date().toISOString(),event_type:type,accuracy_m:coords.accuracy}};
  text('fix',type+' · Estimated accuracy '+Math.round(coords.accuracy)+' m. Keep private.');
  el('save').hidden=false;
  el('save').onclick=()=>download('private.geojson',JSON.stringify({type:'FeatureCollection',features:[point]}),'application/geo+json');
 },()=>{el('gps').disabled=false;text('fix','Location unavailable. Check permission.')},{timeout:10000});
};
sample();
