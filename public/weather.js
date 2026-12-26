/* Ankara weather controls. Weather is a separate, non-editable map overlay. */
const AnkaraWeather = (() => {
  let overlay, enabled = false, mode = 'temperature_2m', rows = [], loading = null, fetched = 0, control, local = null, locationStatus = 'idle';
  const tr = () => String(window.getLanguage()).toLowerCase() === 'tr';
  const s = (a,b) => tr() ? a : b;
  const modes = () => [['temperature_2m',s('Sıcaklık','Temperature'),'°C'],['precipitation',s('Yağış','Precipitation'),'mm'],['wind_speed_10m',s('Rüzgâr','Wind'),'km/h'],['weather_code',s('Hava koşulları','Conditions'),'']];
  const condition = c => c === 0 ? s('Açık','Clear') : c <= 3 ? s('Bulutlu','Cloudy') : c <= 48 ? s('Sisli','Fog') : c >= 71 && c <= 77 || c >= 85 && c <= 86 ? s('Karlı','Snow') : c >= 95 ? s('Fırtına','Thunderstorm') : s('Yağışlı','Rain');
  const symbol = c => c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '≋' : c >= 71 && c <= 77 || c >= 85 && c <= 86 ? '❄' : c >= 95 ? 'ϟ' : '☂';
  const fmt = (v,u) => Number.isFinite(v) ? `${Math.round(v*10)/10} ${u}` : '—';
  const weatherFields = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m';
  let proxyRetryAt = 0;
  async function fetchWeather(url, options = {}, timeout = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) throw Error('Weather HTTP ' + response.status);
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  function validWeather(rows, points) {
    return Array.isArray(rows) && rows.length === points.length && rows.every(r => r && Number.isFinite(r.temperature_2m));
  }
  async function directWeather(points) {
    const rows = [];
    for (let i = 0; i < points.length; i += 40) {
      const batch = points.slice(i, i + 40).map(p => p.map(v => Math.round(v * 100) / 100));
      const params = new URLSearchParams({latitude: batch.map(p => p[0]).join(','), longitude: batch.map(p => p[1]).join(','), current: weatherFields, timezone: 'Europe/Istanbul'});
      const data = await fetchWeather('https://api.open-meteo.com/v1/forecast?' + params, {}, 15000);
      const values = Array.isArray(data) ? data : [data];
      if (values.length !== batch.length || values.some(v => !v || !v.current)) throw Error('Invalid weather response');
      values.forEach((v,j) => rows.push({lat: batch[j][0], lon: batch[j][1], ...v.current}));
    }
    if (!validWeather(rows, points)) throw Error('Invalid weather response');
    return rows;
  }
  async function request(points) {
    if (Date.now() >= proxyRetryAt) {
      try {
        const rows = await fetchWeather('/api/ankara-weather', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({points})}, 12000);
        if (!validWeather(rows, points)) throw Error('Invalid weather response');
        return rows;
      } catch { proxyRetryAt = Date.now() + 5 * 60 * 1000; }
    }
    return directWeather(points);
  }
  function source() { return '<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>'; }
  let timer, watch, busy = false, lastPoint = null, lastRequest = 0, requestedKey = '', pendingRefresh = false;
  function localRender() {
    if (!control) return;
    const temp = local?.temperature_2m;
    control.textContent = Number.isFinite(temp) ? `${symbol(local.weather_code)} ${Math.round(temp)}°C` : '—°C';
    control.title = (locationStatus === 'fallback' ? s('Ankara merkezi','Ankara centre') : s('Mevcut konum','Current location')) + (local ? ' · '+condition(local.weather_code) : '') + ' · Open-Meteo';
    control.setAttribute('aria-label', control.title + ' ' + control.textContent);
  }
  async function refreshLocal(force = false) {
    const point = lastPoint || [39.93,32.86];
    const key = point.map(v=>v.toFixed(2)).join(',');
    if (busy) { if(key !== requestedKey) pendingRefresh = true; return; }
    if (!force && key === requestedKey && Date.now()-lastRequest < 300000) return;
    busy = true; requestedKey = key; lastRequest = Date.now();
    try {
      const [result] = await request([point]);
      if (!result || !Number.isFinite(result.temperature_2m)) throw Error('weather');
      local = result; locationStatus = lastPoint ? 'gps' : 'fallback';
    } catch { if (!local) locationStatus = 'error'; }
    finally { busy = false; localRender(); if(pendingRefresh){pendingRefresh=false;refreshLocal();} }
  }
  function init(m) {
    if (overlay) return;
    overlay = L.layerGroup();
    control = document.createElement('a');
    control.className = 'aw-header';
    control.href = 'https://open-meteo.com/';
    control.target = '_blank'; control.rel = 'noopener noreferrer';
    const logout = document.getElementById('btn-logout');
    if (logout) logout.before(control);
    localRender();
    if (navigator.geolocation) {
      watch = navigator.geolocation.watchPosition(p=>{
        lastPoint = [p.coords.latitude,p.coords.longitude]; refreshLocal();
      },()=>{ if(!lastPoint) refreshLocal(); },{enableHighAccuracy:false,maximumAge:60000,timeout:10000});
      setTimeout(()=>{if(!lastPoint)refreshLocal();},11000);
    } else refreshLocal();
    timer = setInterval(()=>refreshLocal(true),300000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLocal();});
  }
  function color(v,max,min=0) { const n=Math.max(0,Math.min(1,(v-min)/(max-min))); return `hsl(${Math.round(240*(1-n))},75%,45%)`; }
  function draw() {
    overlay.clearLayers();
    for (const r of rows) {
      const v = r[mode]; if (!Number.isFinite(v)) continue;
      const text = mode === 'weather_code' ? symbol(v) : mode === 'wind_speed_10m' ? '↑ '+Math.round(v) : Math.round(v*10)/10;
      const col = mode === 'temperature_2m' ? color(v,35,-15) : mode === 'precipitation' ? color(v,5) : mode === 'wind_speed_10m' ? color(v,60) : '#334155';
      const html = `<span style="background:${col}">${mode === 'wind_speed_10m' ? `<i style="display:inline-block;transform:rotate(${(Number(r.wind_direction_10m)||0)+180}deg)">↑</i> ${Math.round(v)}` : text}</span>`;
      const marker = L.marker([r.lat,r.lon],{icon:L.divIcon({className:'aw-marker',html,iconSize:[42,24],iconAnchor:[21,12]}),interactive:false,keyboard:false});
      overlay.addLayer(marker);
    }
  }
  async function load() {
    if (Date.now()-fetched < 1800000 && rows.length) return;
    if (loading) return loading;
    loading = (async()=>{
      const response = await fetchBoundaryResponse(); const b = await response.json();
      if (!b.enabled || !b.geojson) throw Error('boundary');
      const gj=b.geojson, bounds=_geojsonBBox(gj), points=[];
      const inside=(x,y)=>gj.type==='FeatureCollection'?gj.features.some(f=>_geomContains(f.geometry,x,y)): _geomContains(gj.type==='Feature'?gj.geometry:gj,x,y);
      for(let y=Math.ceil(bounds.getSouth()/0.09)*0.09;y<=bounds.getNorth();y+=0.09) for(let x=Math.ceil(bounds.getWest()/0.12)*0.12;x<=bounds.getEast();x+=0.12) if(inside(x,y)) points.push([+y.toFixed(2),+x.toFixed(2)]);
      if (!points.length || points.length>400) throw Error('grid');
      rows=await request(points); fetched=Date.now();
    })();
    try { await loading; } finally { loading=null; }
  }
  function panel(list,m) {
    if (!overlay) init(m);
    const wrap=document.createElement('div'); wrap.className='aw-panel';
    const label=document.createElement('label'), check=document.createElement('input'); check.type='checkbox'; check.checked=enabled; label.append(check,document.createTextNode(' '+s('Hava Durumu','Weather'))); wrap.append(label);
    const details=document.createElement('div'); details.hidden=!enabled; wrap.append(details);
    const select=document.createElement('select'); for(const [v,n,u] of modes()) { const o=new Option(n+(u?' ('+u+')':''),v); select.add(o); } select.value=mode; details.append(select);
    const status=document.createElement('div'); status.className='aw-status'; details.append(status);
    const credit=document.createElement('div'); credit.innerHTML=source(); details.append(credit);
    async function refresh(){ if(!enabled)return; status.textContent=s('Yükleniyor…','Loading…'); try { await load(); if(enabled){draw(); overlay.addTo(m); status.textContent=s('Model verisi · yaklaşık 10 km','Model data · approx. 10 km')+' · '+(rows[0]?.time||'');} } catch { status.textContent=s('Veri alınamadı. Tekrar açmayı deneyin.','Unavailable. Toggle to retry.'); } }
    check.onchange=()=>{enabled=check.checked;details.hidden=!enabled;if(enabled)refresh();else m.removeLayer(overlay);};
    select.onchange=()=>{mode=select.value;if(rows.length)draw();};
    list.append(wrap); if(enabled)refresh(); localRender();
  }
  return {init,panel};
})();
