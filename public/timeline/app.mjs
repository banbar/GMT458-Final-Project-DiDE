import {read,series,compare} from './time.mjs';
const el=id=>document.getElementById(id);
const text=(id,value)=>el(id).textContent=value;
const label=p=>p.length===4?p:new Date(p+'-01T00:00:00Z').toLocaleString(t('en-GB','tr-TR'),{month:'short',year:'numeric',timeZone:'UTC'});
const signed=x=>x>0?'+'+x:String(x);
const map=L.map('map',{preferCanvas:true,zoomSnap:0.25,minZoom:1,maxZoom:18}).setView([39.92,32.82],11);
L.control.scale({imperial:false}).addTo(map);
const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:19});
streets.on('tileerror',()=>{tileWarning()});
let lastWarn=0;
function tileWarning(){if(el('osm').checked&&Date.now()-lastWarn>30000){lastWarn=Date.now();notice(t('Street map unavailable. Points are still visible.','Yol haritası yüklenemedi. Noktalar görünür.'))}}
el('osm').onchange=()=>{if(el('osm').checked)streets.addTo(map);else{streets.remove();el('notice').hidden=true}};
let trMode=false;
const t=(en,tr)=>trMode?tr:en;
const translations={
 'Environmental Time Machine':'Çevresel Zaman Makinesi','Ankara sample':'Ankara örneği','＋ Open GeoJSON':'＋ GeoJSON aç','Group by':'Dönem','Month':'Ay','Year':'Yıl','Event type':'Olay türü','Heat':'Yoğunluk','Points':'Noktalar','OSM streets':'OSM yollar','Fit':'Sığdır','Split':'Böl','● Selected period':'● Seçili dönem','Low':'Düşük','High density':'Yüksek yoğunluk','Period comparison':'Dönem karşılaştırması','Compare with':'Karşılaştır','Selected':'Seçilen','Change':'Fark','Change by area':'Bölgesel değişim','Area':'Bölge','Now':'Şimdi','↓ Save trend CSV':'↓ CSV indir','How to use your DiDE export':'DiDE verisi nasıl açılır?','Collect a private test point':'Özel test noktası kaydet','Use my location':'Konumumu kullan','Save point':'Noktayı kaydet','Noise':'Gürültü','Water':'Su','Air':'Hava','Waste':'Atık','Report dates use UTC. Empty periods mean no records in the file. OSM streets requests tiles for the visible area.':'Tarihler UTC saatine göredir. Boş dönemlerde dosyada kayıt yoktur. OSM yollar seçeneği görünen alanın haritasını internetten alır.',
 'On HTTPS or localhost you can save a dated observation to this device. The app never sends it to DiDE. Keep the file private.':'HTTPS veya localhost üzerinde tarihli bir gözlemi cihazınıza kaydedebilirsiniz. Uygulama veriyi DiDE’ye göndermez. Dosyayı gizli tutun.'
};
Object.assign(translations,{
 'Analysis':'Analiz','Map settings':'Harita ayarları','Open data':'Açık veri','Switch theme':'Tema değiştir','Sign in':'Giriş','Register':'Kayıt ol','Username':'Kullanıcı adı','Password':'Parola','Sign out':'Oturumu kapat','Save language, theme and OSM':'Dil, tema ve OSM seçimini kaydet','3–24 characters · A–Z, 0–9, _':'3–24 karakter · A–Z, 0–9, _','8–128 characters':'8–128 karakter','Only the public sample contains coordinates. CSV contains counts.':'Koordinatlar yalnızca örnek veri indirmesinde yer alır. CSV dosyası dönem sayılarını içerir.','DiDE · Sign in / Register':'DiDE · Giriş / Kayıt ol'
});
const area=name=>trMode?({West:'Batı',North:'Kuzey',Centre:'Merkez',South:'Güney',East:'Doğu'})[name]||name:name;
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
el('swipe').setAttribute('aria-pressed','false');el('swipe').onclick=()=>{el('swipe').setAttribute('aria-pressed',el('swipe').getAttribute('aria-pressed')!=='true');closePanels();render()};
el('theme').onclick=()=>document.body.classList.toggle('light');
el('expand').onclick=()=>{const wide=el('atlas').classList.toggle('wide');text('expand',wide?'✕':'⛶');el('expand').setAttribute('aria-pressed',wide);closePanels();adjust()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&el('atlas').classList.contains('wide'))el('expand').click()});
new ResizeObserver(()=>{map.invalidateSize({pan:true,animate:false});second.invalidateSize({pan:false});el("divider").oninput();sync()}).observe(el('stage'));
let skipped=0;
function info(){text('info',(demo?t('Ankara · Synthetic sample','Ankara · Sentetik örnek'):t('Local file','Yerel dosya'))+' · '+rows.length+t(' reports · ',' bildirim · ')+skipped+t(' skipped · UTC',' atlandı · UTC'))}
function switchLang(){
 if(!rows.length)return;
 stop();trMode=!trMode;document.documentElement.lang=t('en','tr');
 for(const [id,en,tr] of [['expand','Expand map','Haritayı büyüt'],['divider','Compare maps','Haritaları karşılaştır'],['theme','Switch theme','Temayı değiştir'],['back','Previous period','Önceki dönem'],['next','Next period','Sonraki dönem'],['slider','Selected period','Seçili dönem'],['speed','Playback speed','Oynatma hızı']])el(id).setAttribute('aria-label',t(en,tr));
 for(const [node,value,k] of original)node.data=t(value,value.replace(k,translations[k]));
 for(const [i,o] of [...el('type').options].entries())o.text=i?(demo?localized(o.value):o.value):t('All events','Tüm olaylar');
 const old=idx,base=el('base').value;group();el('base').value=base;change(old);info();refreshUI();
};

const markers=L.layerGroup().addTo(map);
let heat,rows=[],groups=[],idx=0,timer=null,demo=false;
const latlng=r=>[r.y,r.x];
function adjust(){
 const bottom=el('atlas').classList.contains('wide')?0:Math.round(document.querySelector('.dock').getBoundingClientRect().height)+24;
 el('atlas').style.setProperty('--bottom',bottom+'px');
 return bottom;
}
function fit(){
 if(!rows.length)return;
 const slim=innerWidth<751,short=el('stage').clientHeight<460;
 const bottom=adjust();
 map.fitBounds(rows.map(latlng),{animate:false,paddingTopLeft:[slim?55:60,short?36:72],paddingBottomRight:[60,Math.min(bottom+10,el('stage').clientHeight*.46)],maxZoom:15});
}
new ResizeObserver(adjust).observe(document.querySelector('.dock'));
el('fit').onclick=()=>{closePanels();fit()};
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
 text('when',label(now.period)+' · '+s.current+t(' reports',' bildirim'));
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
  if(!el('dots').checked)continue;
  for(const r of period.items){
   const node=document.createElement('span');node.textContent=label(period.period)+' · '+r.type+' · '+r.zone;
   L.circleMarker(latlng(r),{radius:active?5:7,color:active?'#fff':'#db7400',weight:active?1.4:2,fillColor:active?'#2166ef':'#efa950',fillOpacity:active?1:0.09}).bindTooltip(node).addTo(dual&&!active?older:markers);
  }
 }
 if(demo)for(const [name,y,x] of [['West',39.93,32.72],['North',39.99,32.82],['Centre',39.92,32.85],['East',39.91,32.94],['South',39.85,32.81]]){
   for(const layer of dual?[older,markers]:[markers])L.marker([y,x],{interactive:false,icon:L.divIcon({className:'place',html:'<span>'+(trMode?({West:'Batı',North:'Kuzey',Centre:'Merkez',South:'Güney',East:'Doğu'})[name]:name)+'</span>',iconAnchor:[24,13]})}).addTo(layer);
 }
 const table=el('zones');table.replaceChildren();
 for(const z of s.changes.slice(0,50)){
  const tr=table.insertRow();
  for(const v of [demo?area(z.zone):z.zone,valid?z.previous:'—',z.current,valid?signed(z.delta):'—'])tr.insertCell().textContent=v;
  tr.firstChild.style.setProperty('--portion',100*z.current/Math.max(1,s.current)+'%');
  tr.lastChild.className=valid?(z.delta>0?'up':z.delta<0?'down':''):'';
 }
 const top=s.changes[0];
 text('insight',trMode?(!valid?'Başka bir referans seçin veya ileri gidin.':!top?'İki dönemde de bildirim yok.':!top.delta?'Sayılar değişmedi.':top.zone==='Unknown'?'Bazı kayıtlarda bölge bilgisi yok.':'En büyük mutlak değişim '+(demo?area(top.zone):top.zone)+' ('+signed(top.delta)+').'):!valid?'Choose another reference or move forward.':!top?'No reports in either period.':!top.delta?'Counts are unchanged.':top.zone==='Unknown'?'Area label missing for some reports.':top.zone+' shows the largest absolute change ('+signed(top.delta)+').');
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
 if(!demo){el('osm').checked=false;el('osm').onchange();syncTiles()}
 el('info').className='';skipped=result.skipped;info();
 el('type').replaceChildren(new Option(t('All events','Tüm olaylar'),''));
 for(const t of [...new Set(rows.map(r=>r.type))].sort())el('type').add(new Option(demo?localized(t):t,t));
 el('unit').value='month';group();fit();closePanels();if(demo&&el("osm").checked)streets.addTo(map);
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
const panels={menu:'settings',data:'exports',stats:'results',locate:'position'};
function closePanels(){
 for(const [button,id] of Object.entries(panels)){
  el(id).hidden=true;el(button).setAttribute('aria-pressed','false');el(button).setAttribute('aria-expanded','false');
 }
}
for(const [button,id] of Object.entries(panels)){
 el(button).setAttribute('aria-controls',id);
 el(button).onclick=()=>{
  const show=el(id).hidden;closePanels();
  if(show){el(id).hidden=false;el(button).setAttribute('aria-pressed','true');el(button).setAttribute('aria-expanded','true')}
 };
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePanels()});
el('stage').addEventListener('pointerdown',closePanels);
el('fold').onclick=()=>{
 const folded=el('track').hidden=!el('track').hidden;
 el('fold').setAttribute('aria-expanded',!folded);text('fold',folded?'⌃':'⌄');fit();
};
if(innerHeight<530){el('fold').click()}
el('geo').onclick=()=>{
 const a=document.createElement('a');a.href='./demo.geojson';a.download='Ankara-synthetic.geojson';a.click();
};
let noteTimer;
function notice(msg){
 clearTimeout(noteTimer);text('notice',msg);el('notice').hidden=false;
 noteTimer=setTimeout(()=>el('notice').hidden=true,4200);
}
let username=null,mode='login',native=false;
function registrationRules(value){
 return [value.length>=8 && value.length<=24,/[A-Z]/.test(value),/[a-z]/.test(value),/[0-9]/.test(value),/^[a-zA-Z0-9]+$/.test(value)];
}
function checkRegistration(){
 const signingUp=mode==='signup';
 const input=el('password'),repeat=el('repeatEntry');
 el('signupExtras').hidden=!signingUp;
 input.parentElement.nextElementSibling.hidden=signingUp;
 input.maxLength=repeat.maxLength=signingUp?24:128;
 el('password').setAttribute('aria-describedby',signingUp?'ruleList':'loginHint');
 repeat.disabled=!signingUp;
 repeat.required=signingUp;
 text('repeatLabel',t('Confirm password','Parolayı tekrarla'));
 const labels=trMode?['8–24 karakter','Büyük harf','Küçük harf','Rakam','Yalnızca A–Z, a–z ve 0–9']:['8–24 characters','Uppercase letter','Lowercase letter','Number','Only A–Z, a–z and 0–9'];
 const flags=registrationRules(input.value);
 el('ruleList').replaceChildren(...labels.map((label,i)=>{
  const item=document.createElement('span');
  item.className=flags[i]?'met':'';
  item.textContent=(flags[i]?'✓ ':'○ ')+label;
  return item;
 }));
 const same=input.value===repeat.value;
 text('repeatStatus',repeat.value?(same?t('✓ Passwords match','✓ Parolalar eşleşiyor'):t('Passwords do not match.','Parolalar eşleşmiyor.')):'');
 return !signingUp||(flags.every(Boolean)&&same);
}
el('credentials').addEventListener('input',()=>{text('message','');checkRegistration()});
function refreshUI(){
 checkRegistration();
 for(const [id,label] of [['stats','Period comparison'],['swipe','Split'],['menu','Map settings'],['locate','Collect a private test point'],['theme','Switch theme']]){
  el(id).title=localized(label);el(id).setAttribute('aria-label',localized(label));
 }
 el('tr').setAttribute('aria-pressed',trMode);el('en').setAttribute('aria-pressed',!trMode);
 text('accountName',username||t('Sign in','Giriş'));
 el('account').setAttribute('aria-label',username||t('Sign in or register','Giriş veya kayıt'));
 el('account').title=el('account').getAttribute('aria-label');
 el('credentials').hidden=!!username||native;
 el('profile').hidden=!username||native;
 el('native').hidden=!native;
 text('authNote',native?t('Use the main DiDE account page.','Ana DiDE sayfasından giriş yapın veya kayıt olun.'):username?t('Signed in as ','Oturum açık · ')+username:t('Separate demo account. Use a unique test password. Accounts can reset when the free service restarts.','Ayrı bir demo hesabı. Başka yerde kullanmadığınız bir deneme parolası seçin. Ücretsiz servis yeniden başladığında hesaplar silinebilir.'));
 el('password').autocomplete=mode==='login'?'current-password':'new-password';
 el('signup').setAttribute('aria-pressed',mode==='signup');
 el('signIn').setAttribute('aria-pressed',mode==='login');
 text('submit',mode==='login'?t('Sign in','Giriş'):t('Register','Kayıt ol'));
}
el('tr').onclick=()=>{if(!trMode)switchLang()};
el('en').onclick=()=>{if(trMode)switchLang()};
async function api(path,data){
 const opts=data?{method:'POST',headers:{'Content-Type':'application/json','X-Timeline':'1'},body:JSON.stringify(data)}:{};
 const r=await fetch('./account/'+path,{...opts,cache:'no-store'});
 if(path==='me'&&(r.status===404||!r.headers.get('content-type')?.includes('application/json'))){native=true;return {}}
 const answer=await r.json();
 if(!r.ok)throw Error(answer.error);
 return answer;
}
function applyProfile(result){
 username=result.name||null;
 if(result.prefs){
  const p=result.prefs;
  document.body.classList.toggle('light',!p.dark);
  if(trMode!==p.tr)switchLang();
  if(demo){el('osm').checked=p.osm;el('osm').onchange();syncTiles()}
 }
 refreshUI();
}
const messages={
 taken:['This username already exists. Try another one or sign in.','Bu kullanıcı adı zaten var. Başka bir ad seçin veya giriş yapın.'],
 weak:['Please meet all requirements.','Lütfen tüm koşulları da sağlayın.'],
 denied:['Invalid login details.','Giriş bilgileri hatalı.'],
 wait:['Try again in a few minutes.','Birkaç dakika sonra tekrar deneyin.'],
 login:['Sign in again.','Yeniden giriş yapın.'],
 invalid:['Check the name and password length.','Ad ve parola uzunluğunu kontrol edin.']
};
function problem(e){
 if(e.message==='login')applyProfile({});
 text('message',t(...(messages[e.message]||['Service unavailable. Please retry.','Hizmete ulaşılamadı. Tekrar deneyin.'])));
}
el('account').onclick=()=>{closePanels();stop();text('message','');refreshUI();el('auth').showModal()};
el('dismiss').onclick=()=>el('auth').close();
el('auth').onclose=()=>el('credentials').reset();
for(const id of ['signIn','signup'])el(id).onclick=()=>{
 mode=id==='signup'?'signup':'login';text('message','');el('password').value='';el('repeatEntry').value='';refreshUI();
};
el('credentials').onsubmit=async e=>{
 e.preventDefault();
 if(!checkRegistration()){
  if(!registrationRules(el('password').value).every(Boolean)){problem(new Error('weak'));el('password').focus()}else el('repeatEntry').focus();
  return;
 }
 el('submit').disabled=true;
 try{
  applyProfile(await api(mode,{name:el('username').value,password:el('password').value}));
  el('credentials').reset();el('auth').close();notice(t('Signed in · ','Giriş yapıldı · ')+username);
 }catch(e){problem(e)}finally{el('submit').disabled=false}
};
el('logout').onclick=async()=>{try{applyProfile(await api('logout',{}));mode='login';el('auth').close()}catch(e){problem(e)}};
el('savePrefs').onclick=async()=>{
 try{
  await api('prefs',{dark:!document.body.classList.contains('light'),osm:el('osm').checked,tr:trMode});
  text('message',t('Preferences saved.','Tercihler kaydedildi.'));
 }catch(e){problem(e)}
};
refreshUI();
await sample();

try{applyProfile(await api('me'))}catch{notice(t('Demo accounts unavailable.','Demo hesaplarına ulaşılamadı.'))}


// Real OSM facilities have no event dates. Keep the sample timeline separate.
let wcMap,wcBase,wcLayer,wcRows,wcBounds;
const wcNames=()=>({
 all:t('All toilets','Tüm tuvaletler'),yes:t('Public access tagged','Genel erişim etiketli'),unknown:t('Access unknown','Erişim belirsiz'),
 park:t('Near a park','Park yakınında'),fuel:t('Near a fuel station','Benzinlik yakınında'),mosque:t('Near a mosque','Cami yakınında'),venue:t('Mosques with toilets','Tuvaleti olan camiler')
});
function wcMatches(p,k){
 if(k==='venue')return p.kind==='mosque';
 return p.kind==='wc'&&(k==='all'||p.access===k||p.near.includes(k));
}
function wcPopup(p,lat,lon){
 const box=document.createElement('div'),names=wcNames();
 function line(s,tag='div'){const n=document.createElement(tag);n.textContent=s;box.append(n);return n}
 line(p.name||(p.kind==='wc'?t('Toilet','Tuvalet'):t('Mosque · WC','Cami · WC')),'strong');
 line(names[p.access]);
 for(const key of p.near)line(names[key]);
 const val=v=>v==='yes'?t('Yes','Evet'):v==='no'?t('No','Hayır'):v==='limited'?t('Limited','Sınırlı'):t('Unknown','Bilinmiyor');
 line(t('Fee: ','Ücret: ')+val(p.fee));
 line(t('Wheelchair access: ','Tekerlekli sandalye: ')+val(p.wheelchair));
 if(p.opening_hours)line(p.opening_hours);
 function link(title,url){const a=line(title,'a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.style.display='block'}
 link(t('Google Maps directions ↗','Google Maps yol tarifi ↗'),'https://www.google.com/maps/dir/?api=1&destination='+lat+','+lon);
 link(t('OSM record ↗','OSM kaydı ↗'),'https://www.openstreetmap.org/'+p.osm);
 return box;
}
function wcFit(){
 if(!wcBounds?.isValid())return;
 wcMap.invalidateSize();wcMap.fitBounds(wcBounds,{padding:[32,32],maxZoom:16,animate:false});
}
function wcDraw(){
 wcLayer.clearLayers();wcBounds=L.latLngBounds([]);
 const k=el('wcFilter').value,rows=wcRows.filter(r=>wcMatches(r.properties,k));
 const confirmed=rows.filter(r=>r.properties.access==='yes').length;
 text('wcCaption',rows.length+t(' locations · ',' konum · ')+confirmed+t(' public (teal) · ',' genel erişim (yeşil) · ')+(rows.length-confirmed)+t(' unknown (amber)',' belirsiz (turuncu)'));
 for(const r of rows){
  const [lon,lat]=r.geometry.coordinates,p=r.properties;
  wcBounds.extend([lat,lon]);
  L.circleMarker([lat,lon],{radius:8,color:'#fff',weight:2,fillColor:p.access==='yes'?'#00786a':'#c96508',fillOpacity:.96})
   .bindPopup(()=>wcPopup(p,lat,lon),{maxWidth:220,autoPanPadding:[15,15]}).addTo(wcLayer);
 }
 wcFit();
}
el('wcOpen').onclick=async()=>{
 stop();closePanels();
 const dlg=el('wcView');
 text('wcTitle',t('Ankara · Toilet map','Ankara · Tuvalet haritası'));
 text('wcFit',t('Fit','Sığdır'));
 text('wcNote',t('OSM · 28 Dec 2026. Proximity ≤120 m does not imply access. Verify before visiting.','OSM · 28 Ara 2026. Yakınlık (≤120 m) erişim garantisi vermez. Gitmeden önce kontrol edin.'));
 el('wcClose').setAttribute('aria-label',t('Close','Kapat'));
 el('wcFilter').setAttribute('aria-label',t('Filter facilities','Tesisleri filtrele'));
 el('wcTiles').checked=el('osm').checked;
 dlg.showModal();
 if(!wcMap){
  wcMap=L.map('wcMap',{zoomSnap:.25,maxZoom:19}).setView([39.93,32.85],11);
  wcBase=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19});
  wcLayer=L.layerGroup().addTo(wcMap);
  wcMap.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>');
  new ResizeObserver(()=>wcMap.invalidateSize()).observe(el('wcMap'));
 }
 el('wcFilter').disabled=true;
 try{
  if(!wcRows)wcRows=(await (await fetch('./wc.geojson')).json()).features;
  if(!dlg.open)return;
  el('wcFilter').replaceChildren(...Object.entries(wcNames()).map(([k,s])=>new Option(s+' ('+wcRows.filter(r=>wcMatches(r.properties,k)).length+')',k)));
  el('wcFilter').disabled=false;wcDraw();el('wcTiles').onchange();
 }catch{ text('wcCaption',t('Cannot load WC data.','WC verisi yüklenemedi.')) }
};
el('wcTiles').onchange=()=>el('wcTiles').checked?wcBase.addTo(wcMap):wcBase.remove();
el('wcFilter').onchange=wcDraw;
el('wcFit').onclick=wcFit;
el('wcClose').onclick=()=>el('wcView').close();
el('wcView').onclose=()=>{wcMap.closePopup();wcBase.remove()};
