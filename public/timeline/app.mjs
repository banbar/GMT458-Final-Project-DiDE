import {read,series,compare} from './time.mjs';
const el=id=>document.getElementById(id);
const text=(id,value)=>el(id).textContent=value;
const label=p=>p.length===4?p:new Date(p+'-01T00:00:00Z').toLocaleString(t('en-GB','tr-TR'),{month:'short',year:'numeric',timeZone:'UTC'});
const signed=x=>x>0?'+'+x:String(x);
const map=L.map('map',{preferCanvas:true,zoomSnap:0.25,minZoom:1,maxZoom:18}).setView([39.92,32.82],11);
L.control.scale({imperial:false}).addTo(map);
const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:19});
streets.on('tileerror',()=>{text('hint','Street tiles unavailable. The event layers still work.')});
el('osm').onchange=()=>el('osm').checked?streets.addTo(map):streets.remove();
let trMode=false;
const t=(en,tr)=>trMode?tr:en;
const translations={
 'Environmental Time Machine':'Çevresel Zaman Makinesi','Ankara sample':'Ankara örneği','＋ Open GeoJSON':'＋ GeoJSON aç','Group by':'Dönem','Month':'Ay','Year':'Yıl','Event type':'Olay türü','Heat':'Yoğunluk','Points':'Noktalar','OSM streets':'OSM yollar','Fit':'Sığdır','Split':'Böl','● Selected period':'● Seçili dönem','Low':'Düşük','High density':'Yüksek yoğunluk','Period comparison':'Dönem karşılaştırması','Compare with':'Karşılaştır','Selected':'Seçilen','Change':'Fark','Change by area':'Bölgesel değişim','Area':'Bölge','Now':'Şimdi','↓ Save trend CSV':'↓ CSV indir','How to use your DiDE export':'DiDE verisi nasıl açılır?','Collect a private test point':'Özel test noktası kaydet','Use my location':'Konumumu kullan','Save point':'Noktayı kaydet','Noise':'Gürültü','Water':'Su','Air':'Hava','Waste':'Atık','Report dates use UTC. Empty periods mean no records in the file. OSM streets requests tiles for the visible area.':'Tarihler UTC saatine göredir. Boş dönemlerde dosyada kayıt yoktur. OSM yollar seçeneği görünen alanın haritasını internetten alır.',
 'On HTTPS or localhost you can save a dated observation to this device. The app never sends it to DiDE. Keep the file private.':'HTTPS veya localhost üzerinde tarihli bir gözlemi cihazınıza kaydedebilirsiniz. Uygulama veriyi DiDE’ye göndermez. Dosyayı gizli tutun.'
};
const original=[];
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
while(walker.nextNode()){
 const n=walker.currentNode,k=n.data.trim();
 if(k.startsWith('Extract events'))translations[k]='Profilinizden indirdiğiniz ZIP içindeki events.geojson dosyasını çıkarıp açın. created_at, event_type ve nokta koordinatları kullanılır. Bölge için district veya zone alanı gerekir. Dosya sınırı 5 MiB ve 20.000 kayıttır. Geçersiz noktalar ve tarihler atlanır. Saat içeren tarihlere saat dilimini ekleyin. Özel dosyalarda OSM yolları kapalı tutun.';
 if(k.startsWith('GMT458 ·'))translations[k]='GMT458 · Utku Keklik / Leaflet & Leaflet.heat · Örnek bölgeler kurgusaldır';
 if(Object.hasOwn(translations,k))original.push([n,n.data,k]);
}
for(const o of el('kind').options)o.value=o.text;
const localized=k=>trMode&&Object.hasOwn(translations,k)?translations[k]:k;
const second=L.map('refmap',{attributionControl:false,zoomControl:false,preferCanvas:true,zoomSnap:0.25,minZoom:1,maxZoom:18,zoomAnimation:false}).setView(map.getCenter(),map.getZoom());
const older=L.layerGroup().addTo(second);
const split=()=>!el('mask').hidden;
function sync(){if(split())second.setView(map.getCenter(),map.getZoom(),{animate:false})}
map.on('move zoom',sync);
const otherTiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19});
function syncTiles(){
 if(split()&&el('osm').checked){if(!second.hasLayer(otherTiles))otherTiles.addTo(second)}
 else otherTiles.remove();
}
el('osm').addEventListener('change',syncTiles);
el('divider').oninput=()=>el('stage').style.setProperty('--cut',(16+(el('stage').clientWidth-32)*el('divider').value/100)+'px');
el('swipe').onclick=()=>{el('swipe').setAttribute('aria-pressed',el('swipe').getAttribute('aria-pressed')!=='true');render()};
el('theme').onclick=()=>{text('theme',document.body.classList.toggle('light')?'☾':'☀')};
el('expand').onclick=()=>{const wide=el('atlas').classList.toggle('wide');text('expand',wide?'✕':'⛶');el('expand').setAttribute('aria-pressed',wide)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&el('atlas').classList.contains('wide'))el('expand').click()});
new ResizeObserver(()=>{map.invalidateSize({pan:true,animate:false});second.invalidateSize({pan:false});el("divider").oninput();sync()}).observe(el('stage'));
let skipped=0;
function info(){text('info',(demo?t('Ankara · Synthetic sample','Ankara · Sentetik örnek'):t('Local file','Yerel dosya'))+' · '+rows.length+t(' reports · ',' bildirim · ')+skipped+t(' skipped · UTC',' atlandı · UTC'))}
el('lang').onclick=()=>{
 if(!rows.length)return;
 stop();trMode=!trMode;document.documentElement.lang=t('en','tr');text('lang',t('TR','EN'));
 for(const [id,en,tr] of [['expand','Expand map','Haritayı büyüt'],['divider','Compare maps','Haritaları karşılaştır'],['theme','Switch theme','Temayı değiştir'],['back','Previous period','Önceki dönem'],['next','Next period','Sonraki dönem'],['slider','Selected period','Seçili dönem'],['speed','Playback speed','Oynatma hızı']])el(id).setAttribute('aria-label',t(en,tr));
 for(const [node,value,k] of original)node.data=t(value,value.replace(k,translations[k]));
 for(const [i,o] of [...el('type').options].entries())o.text=i?(demo?localized(o.value):o.value):t('All events','Tüm olaylar');
 const old=idx,base=el('base').value;group();el('base').value=base;change(old);info();
};

const markers=L.layerGroup().addTo(map);
let heat,rows=[],groups=[],idx=0,timer=null,demo=false;
const latlng=r=>[r.y,r.x];
function fit(){if(rows.length)map.fitBounds(rows.map(latlng),{padding:[32,38],maxZoom:15})}
el('fit').onclick=fit;
function stop(){clearInterval(timer);timer=null;text('play',t('▶ Play','▶ Oynat'))}
function render(){
 const now=groups[idx];if(!now)return;
 const ref=groups[el('base').value==='-1'?idx-1:+el('base').value]||{period:'',items:[]};
 const s=compare(now.items,ref.items);
 for(const key of ['current','previous'])text(key,s[key]);
 const valid=!!ref.period;
 if(!valid)text('previous','—');
 text('change',valid?signed(s.delta):'—');
 el('change').className=valid?(s.delta>0?'up':s.delta<0?'down':''):'';
 text('period',label(now.period)); text('when',label(now.period)+' · '+s.current+t(' reports',' bildirim'));
 el('slider').value=idx;
 el('back').disabled=idx===0;el('next').disabled=idx===groups.length-1;
 const nowDate=label(now.period),compareDate=valid?label(ref.period):'—';
 for(const id of ['nowLabel','colNow'])text(id,nowDate);
 for(const id of ['baseLabel','colBase'])text(id,compareDate);
 text('legNow','● '+nowDate);
 text('legBase',valid?'○ '+compareDate:'');
 el('legBase').hidden=!valid;
 el('density').hidden=!el('heat').checked;
 el('slider').setAttribute('aria-valuetext',el('when').textContent);
 text('percent',valid&&s.previous?'('+signed(Math.round(s.delta*100/s.previous))+'%)':'');
 el('swipe').disabled=!valid;
 const dual=valid&&el('swipe').getAttribute('aria-pressed')==='true';
 el('stage').classList.toggle('dual',dual);
 el('legBase').style.order=dual?'-1':'0';
 el('mask').hidden=el('pair').hidden=!dual;
 if(dual){
  text('leftdate',label(ref.period));text('rightdate',label(now.period));
  second.invalidateSize();sync();
 }
 syncTiles();older.clearLayers();markers.clearLayers();if(heat){heat.remove();heat=null}
 if(el('heat').checked&&s.current)heat=L.heatLayer(now.items.map(r=>[r.y,r.x,0.65]),{maxZoom:10,radius:32,blur:26,minOpacity:0.22,gradient:{0.1:'#299abe',0.4:'#46dcb2',0.65:'#ffd869',1:'#fc573c'}}).addTo(map);
 if(dual&&el('heat').checked&&s.previous)older.addLayer(L.heatLayer(ref.items.map(r=>[r.y,r.x,0.65]),{maxZoom:10,radius:32,blur:26,minOpacity:0.22,gradient:{0.1:'#299abe',0.4:'#46dcb2',0.65:'#ffd869',1:'#fc573c'}}));
 for(const [period,active] of [[ref,false],[now,true]]){
  if((active||dual)&&!el('dots').checked)continue;
  for(const r of period.items){
   const node=document.createElement('span');node.textContent=label(period.period)+' · '+r.type+' · '+r.zone;
   L.circleMarker(latlng(r),{radius:active?5:7,color:active?'#fff':'#ffb458',weight:active?1.4:2,fillColor:active?'#00987c':'#efa950',fillOpacity:active?1:0.09}).bindTooltip(node).addTo(dual&&!active?older:markers);
  }
 }
 if(demo)for(const [name,y,x] of [['West',39.93,32.72],['North',39.99,32.82],['Centre',39.92,32.85],['East',39.91,32.94],['South',39.85,32.81]]){
   for(const layer of dual?[older,markers]:[markers])L.marker([y,x],{interactive:false,icon:L.divIcon({className:'place',html:'<span>'+name+'</span>',iconAnchor:[24,13]})}).addTo(layer);
 }
 const table=el('zones');table.replaceChildren();
 for(const z of s.changes.slice(0,50)){
  const tr=table.insertRow();
  for(const v of [z.zone,valid?z.previous:'—',z.current,valid?signed(z.delta):'—'])tr.insertCell().textContent=v;
  tr.firstChild.style.setProperty('--portion',100*z.current/Math.max(1,s.current)+'%');
  tr.lastChild.className=valid?(z.delta>0?'up':z.delta<0?'down':''):'';
 }
 const top=s.changes[0];
 text('insight',trMode?(!valid?'Başka bir referans seçin veya ileri gidin.':!top?'İki dönemde de bildirim yok.':!top.delta?'Sayılar değişmedi.':top.zone==='Unknown'?'Bazı kayıtlarda bölge bilgisi yok.':'En büyük mutlak değişim '+top.zone+' ('+signed(top.delta)+').'):!valid?'Choose another reference or move forward.':!top?'No reports in either period.':!top.delta?'Counts are unchanged.':top.zone==='Unknown'?'Area label missing for some reports.':top.zone+' shows the largest absolute change ('+signed(top.delta)+').');
 if(valid&&top?.delta){
  const tied=s.changes.filter(item=>Math.abs(item.delta)===Math.abs(top.delta));
  if(tied.length>1)text('insight',trMode?tied.length+' bölgede aynı büyüklükte değişim var ('+Math.abs(top.delta)+').':tied.length+' areas share the largest absolute change ('+Math.abs(top.delta)+').');
 }
 for(const [i,b] of [...el('bars').children].entries())b.className=i===idx?'active':groups[i]===ref?'ref':'';
}
function change(n){idx=n;render()}
function group(){
 stop();groups=series(rows,el('unit').value,el('type').value);
 const base=el('base');base.replaceChildren(new Option(t('Previous period','Önceki dönem'),'-1'));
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
 el('info').className='';skipped=result.skipped;info();
 el('type').replaceChildren(new Option(t('All events','Tüm olaylar'),''));
 for(const t of [...new Set(rows.map(r=>r.type))].sort())el('type').add(new Option(demo?localized(t):t,t));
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
el('base').onchange=render;
for(const id of ['heat','dots'])el(id).onchange=()=>{
 if(!el('heat').checked&&!el('dots').checked)el(id==='heat'?'dots':'heat').checked=true;
 render();
};
el('slider').oninput=()=>{stop();change(+el('slider').value)};
el('back').onclick=()=>{stop();change(Math.max(0,idx-1))};
el('next').onclick=()=>{stop();change(Math.min(groups.length-1,idx+1))};
function play(){
 stop();if(idx===groups.length-1)change(0);text('play',t('Ⅱ Pause','Ⅱ Duraklat'));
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
 text('fix',t('Waiting for permission…','İzin bekleniyor…'));el('gps').disabled=true;
 navigator.geolocation.getCurrentPosition(({coords})=>{
  el('gps').disabled=false;
  const point={type:'Feature',geometry:{type:'Point',coordinates:[coords.longitude,coords.latitude]},properties:{created_at:new Date().toISOString(),event_type:type,accuracy_m:coords.accuracy}};
  text('fix',localized(type)+t(' · Estimated accuracy ',' · Tahmini doğruluk ')+Math.round(coords.accuracy)+t(' m. Keep private.',' m. Gizli tutun.'));
  el('save').hidden=false;
  el('save').onclick=()=>download('private.geojson',JSON.stringify({type:'FeatureCollection',features:[point]}),'application/geo+json');
 },()=>{el('gps').disabled=false;text('fix',t('Location unavailable. Check permission.','Konum alınamadı. İzni kontrol edin.'))},{timeout:10000});
};
sample();
