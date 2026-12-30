'use strict';
(async () => {
  const $ = id => document.getElementById(id);
  const names = { unknown:'Hiç gözlem kaydı yok',not_seen:'Seçili sorun görülmedi',issue:'Sorun görüldü',mixed:'Farklı noktalardan farklı sonuçlar',stale:'Eski kayıt var; güncel gözlem yok' };
  const colors = { unknown:'#82949e',not_seen:'#428b80',issue:'#d0694f',mixed:'#9670a0',stale:'#c6a458' };
  let map, grid, points, marker, selected, coverage, config, requestNumber = 0, historyNumber = 0;
  const message = (text,error=false) => { $('message').textContent=text; $('message').className=error?'error':''; };
  async function api(path,options={}) {
    const headers = { 'Content-Type':'application/json' };
    const token = localStorage.getItem('auth_token');
    if(token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`/api/blindspot${path}`,{ ...options,headers,credentials:'same-origin' });
    if(response.status===401) throw new Error('Canlı DiDE sisteminde önce ana sayfadan hesabınıza giriş yapın; sonra BlindSpot’a dönün.');
    const data = await response.json();
    if(!response.ok) throw new Error(data.error || 'İstek tamamlanamadı.');
    return data;
  }
  function setTime() {
    const now = new Date();
    const local = new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
    $('observed-at').value = local;
    $('observed-at').max = local;
  }
  function paint() {
    if(grid) grid.remove();
    grid=L.geoJSON(coverage,{style:f=>({color:'#fff',weight:1.5,fillColor:colors[f.properties.status],fillOpacity:.4,dashArray:f.properties.status==='unknown'?'4 4':null}),onEachFeature:(f,layer)=>{
      const p=f.properties;
      layer.bindTooltip(`${p.id} · ${names[p.status]} · ${p.recent_count} güncel kayıt`);
      layer.on('click',e=>selectPoint(e.latlng,p.id));
    }}).addTo(map);
    const list=coverage.features.map(f=>f.properties);
    $('stat-coverage').textContent=`${Math.round(list.filter(p=>p.recent_count>0).length/list.length*100)}%`;
    $('stat-unknown').textContent=list.filter(p=>p.status==='unknown').length;
    $('stat-stale').textContent=list.filter(p=>p.status==='stale').length;
  }
  async function refresh() {
    const number=++requestNumber;
    $('refresh').disabled=true;
    try {
      const data=await api(`/coverage?topic=${$('topic').value}&days=${$('days').value}`);
      if(number!==requestNumber) return;
      coverage=data; paint();
      if(selected) await history(selected.id);
    } catch(e) { message(e.message,true); }
    finally { if(number===requestNumber) $('refresh').disabled=false; }
  }
  async function history(id) {
    const number=++historyNumber;
    const host=$('history-list');host.replaceChildren();
    if(points) points.clearLayers();
    const records=await api(`/history/${id}?topic=${$('topic').value}`);
    if(number!==historyNumber) return;
    if(!records.length) { const p=document.createElement('p');p.textContent='Bu konu için henüz gözlem yok. İlk kaydı sen ekleyebilirsin.';host.append(p); }
    for(const record of records) {
      const card=document.createElement('article');card.className='history-item';
      const title=document.createElement('strong');title.textContent=names[record.outcome];title.style.color=colors[record.outcome];
      const note=document.createElement('p');note.textContent=record.note;
      const time=document.createElement('small');time.textContent=new Date(record.observed_at).toLocaleString('tr-TR');
      card.append(title,note,time);host.append(card);
      L.circleMarker([record.lat,record.lng],{radius:5,color:'#fff',weight:1.5,fillColor:colors[record.outcome],fillOpacity:1}).bindTooltip(title.textContent+' · '+time.textContent).addTo(points);
    }
  }
  async function selectPoint(latlng,id) {
    selected={lat:latlng.lat,lng:latlng.lng,id};
    if(marker) marker.remove();
    marker=L.marker(latlng,{icon:L.divIcon({className:'selected-dot',iconSize:[13,13]})}).addTo(map);
    $('selection-title').textContent=id+' · Yeni gözlem';
    $('selection-help').textContent=`${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)} · ${config.topics[$('topic').value]}`;
    $('form-fields').disabled=false;
    try { await history(id); } catch(e) { message(e.message,true); }
  }
  $('observation-form').addEventListener('submit',async e=>{
    e.preventDefault();if(!selected) return;
    $('save').disabled=true;
    try {
      const timestamp=new Date($('observed-at').value);
      if(!Number.isFinite(timestamp.getTime())) throw new Error('Geçerli bir tarih seçin.');
      await api('/observations',{method:'POST',body:JSON.stringify({lng:selected.lng,lat:selected.lat,topic:$('topic').value,outcome:$('outcome').value,note:$('note').value,observed_at:timestamp.toISOString(),scope_confirmed:$('scope').checked})});
      $('note').value='';$('scope').checked=false;$('outcome').value='';setTime();
      message(config.demo?'Demo gözlemi eklendi. Sunucu yeniden başlatıldığında silinir.':'Gözlemin kaydedildi. Teşekkürler.');await refresh();
    } catch(e) { message(e.message,true); }
    finally { $('save').disabled=false; }
  });
  $('topic').addEventListener('change',()=>{message('');$('form-fields').disabled=true;selected=null;if(marker)marker.remove();points.clearLayers();$('selection-title').textContent='Bir konum seç';$('history-list').replaceChildren();refresh();});
  $('days').addEventListener('change',()=>refresh());$('refresh').addEventListener('click',()=>{message('');refresh();});
  $('export').addEventListener('click',()=>{
    if(!coverage)return;
    const data={...coverage,metadata:{demo:config.demo,scope:'Cell-level observation presence, not inspected area or safety',attribution:'DiDE BlindSpot / Elif Ertuğrul'}};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/geo+json'}));
    const a=document.createElement('a');a.href=url;a.download=`blindspot-${coverage.topic}-${coverage.days}days.geojson`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  try {
    setTime();config=await api('/config');
    $('mode').textContent=config.demo?'ÖRNEK VERİ / DEMO':'DiDE / KALICI VERİ';$('demo-notice').hidden=!config.demo;
    if(config.demo) document.querySelector('nav a').textContent='Demo haritası';
    if(typeof L==='undefined')throw new Error('Harita kütüphanesi yüklenemedi. Paket içindeki vendor klasörünü kontrol edin.');
    const a=config.area;
    map=L.map('map',{scrollWheelZoom:true});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'})
      .on('tileerror',()=>{ $('tile-status').hidden=false;$('tile-status').textContent='OpenStreetMap altlığı yüklenemedi. İnternet veya ağ erişimini kontrol edip sayfayı yenileyin. Gözlem gridi çalışmaya devam eder.'; }).addTo(map);
    map.fitBounds([[a.south,a.west],[a.south+a.rows*a.dy,a.west+a.cols*a.dx]]);
    points=L.layerGroup().addTo(map);await refresh();
  } catch(e) { message(e.message,true); }
})();
