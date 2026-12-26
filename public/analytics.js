function summarizeEvents(points) {
  const groups = new Map();
  for (const {cluster} of points) groups.set(cluster,(groups.get(cluster)||0)+1);
  const noise = groups.get(null)||0;
  return {groups, noise, clusters:groups.size-Number(groups.has(null)), clustered:points.length-noise};
}

if (typeof module !== 'undefined' && module.exports) module.exports = summarizeEvents;
else (() => {
  const root = document.querySelector('#analytics-tab');
  const tab = document.querySelector('[data-tab="analytics-tab"]');
  const tr = () => (window.getLanguage?.() || document.documentElement.lang || 'tr').toLowerCase() === 'tr';
  const t = (a,b) => tr() ? a : b;
  const colors = ['#1164ce','#da552b','#008670','#8446c8','#bf2774','#a57600','#1886a8','#4251a7'];
  const color = id => id == null ? '#64748b' : colors[id % colors.length];
  const title = id => id == null ? t('Küme dışı','Noise') : t('Küme ','Cluster ') + id;
  const name = item => (!tr() && item.en) || item.label || '—';
  let map, layer, request;
  const el = selector => root.querySelector(selector);
  let points = [], ring = [], drawing = false, selection, heat;
  const action = key => el('[data-an="'+key+'"]');
  function say(message) { el('[role=status]').textContent = message; }
  function allowExports(yes) {
    for (const kind of ['csv','geojson']) action(kind).disabled = !yes;
  }
  function download(kind) {
    const file = new Blob([eventExport(points,kind)],{type:kind==='csv'?'text/csv;charset=utf-8':'application/geo+json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'DiDE-Ankara.'+kind;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  }
  function timeline() {
    const box = el('.an-series');
    box.replaceChildren();
    const unit = action('unit').value;
    const data = periodCounts(points,unit);
    const max = data.reduce((m,p)=>Math.max(m,p[1]),1);
    for (const [day,n] of data) {
      const col = document.createElement('div'), bar = document.createElement('i');
      const label = periodLabel(day,unit,tr()?'tr-TR':'en-GB');
      col.title = day+' · '+n;
      bar.style.height = (n*80/max)+'px';
      col.append(String(n),bar,label);
      box.append(col);
    }
  }

  // Relative intensity in screen space. Accumulate kernel weights, then colour by alpha.
  function paintHeat() {
    if (!map || heat.hidden) return;
    const size = map.getSize();
    if (!size.x || !size.y) return;
    heat.width=size.x; heat.height=size.y;
    const ctx = heat.getContext('2d',{willReadFrequently:true});
    // Resizing the canvas above resets the clipping region on every redraw.
    clipHeatArea(ctx,ring,pos=>map.latLngToContainerPoint(pos));
    const r = 36;
    for (const p of points) {
      const {x,y}=map.latLngToContainerPoint([p.lat,p.lon]);
      if (x < -r || x > size.x+r || y < -r || y > size.y+r) continue;
      const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,'rgba(0,0,0,.32)');
      gradient.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=gradient;
      ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    const img=ctx.getImageData(0,0,size.x,size.y), a=img.data;
    const ramp=[[44,92,218],[0,177,213],[35,195,127],[255,209,42],[245,70,36],[175,12,64]];
    for(let i=0;i<a.length;i+=4) {
      if(!a[i+3]) continue;
      const value=Math.min(4.999,a[i+3]/45), j=Math.floor(value);
      for(let c=0;c<3;c++) a[i+c]=ramp[j][c]+(value-j)*(ramp[j+1][c]-ramp[j][c]);
      a[i+3]=Math.min(220,a[i+3]*2);
    }
    ctx.putImageData(img,0,0);
  }
  function drawSelection() {
    selection.clearLayers();
    if (ring.length) {
      const coords=ring.map(([x,y])=>[y,x]);
      const style={color:'#183d80',weight:3,fillOpacity:.06,interactive:false,dashArray:drawing?'6 6':null};
      (coords.length>2?L.polygon:L.polyline)(coords,style).addTo(selection);
      if(drawing) coords.forEach(pos=>L.circleMarker(pos,{...style,radius:4,fillOpacity:1}).addTo(selection));
    }
    action('finish').disabled=!drawing || ring.length<3;
    action('undo').disabled=!drawing || !ring.length;
    action('clear').disabled=!drawing && !ring.length;
    action('draw').disabled=drawing;
    el('form button[type=submit]').disabled=drawing;
    el('.an-map').classList.toggle('an-drawing',drawing);
    if(drawing) say(t('Haritaya en az 3 köşe ekle ve Bitir’e bas. ','Click at least 3 vertices, then Finish. ')+ring.length+'/64');
  }
  function startTools() {
    selection=L.layerGroup().addTo(map);
    heat=document.createElement('canvas');
    heat.className='an-heat'; heat.hidden=true; heat.style.pointerEvents="none";
    map.getContainer().append(heat);
    map.on('movestart zoomstart',()=>{heat.style.visibility='hidden';});
    map.on('moveend zoomend resize',()=>{heat.style.visibility='';paintHeat();});
    map.on('click',e=>{
      if(!drawing || ring.length>=64) return;
      ring.push([+e.latlng.lng.toFixed(6),+e.latlng.lat.toFixed(6)]);
      drawSelection();
    });
    action('draw').onclick=()=>{
      request?.abort(); allowExports(false); drawing=true; ring=[]; render([]); drawSelection();
    };
    action('undo').onclick=()=>{ring.pop(); drawSelection();};
    function applyRing(clear) {
      if(clear) ring=[];
      drawing=false; drawSelection(); el('form').requestSubmit();
    }
    action('finish').onclick=()=>applyRing(false);
    action('clear').onclick=()=>applyRing(true);
    action('reset').onclick=()=>{
      el('form').reset();
      el('[name=type]').value='';
      action('mode').value='clusters'; action('unit').value='day';
      action('hull').checked=false;
      applyRing(true);
    };
    action('mode').onchange=action('hull').onchange=()=>plot(false);
    action('unit').onchange=timeline;
    for (const kind of ['csv','geojson']) action(kind).onclick=()=>download(kind);
    action('expand').onclick=async()=>{
      try {
        if(document.fullscreenElement) await document.exitFullscreen();
        else await el('.an-work').requestFullscreen();
      } catch {say(t('Tam ekran kullanılamıyor.','Fullscreen unavailable.'));}
    };
    el('.an-work').onfullscreenchange=()=>{
      action('expand').textContent=document.fullscreenElement?t('Küçült','Exit'):t('Tam ekran','Fullscreen');
      requestAnimationFrame(()=>map?.invalidateSize());
    };
    drawSelection();
  }
  function plot(fit) {
    layer.clearLayers();
    const mode=action('mode').value;
    heat.hidden=mode!=='heat';
    el('.an-key').hidden=heat.hidden;
    const coords=[], grouped=new Map();
    for (const p of points) {
      const pos=[p.lat,p.lon];
      coords.push(pos);
      if(p.cluster!=null){
        if(!grouped.has(p.cluster)) grouped.set(p.cluster,[]);
        grouped.get(p.cluster).push(pos);
      }
      if(mode==='heat') continue;
      const tip=document.createElement('span');
      tip.textContent='#'+p.id+' · '+name(p)+' · '+title(p.cluster)+' · '+(p.day||'—')+' · '+(p.active?t('Aktif','Active'):t('Pasif','Inactive'));
      L.circleMarker(pos,{radius:p.cluster==null?5:8,color:'#fff',weight:1.5,
        fillOpacity:.94,fillColor:color(p.cluster)}).bindTooltip(tip).addTo(layer);
    }
    if(action('hull').checked) for (const [id,group] of grouped) {
      const hull=clusterHull(group);
      if (hull.length>=3) L.polygon(hull,{color:color(id),weight:2,fillOpacity:.1,interactive:false}).addTo(layer).bringToBack();
    }
    map.invalidateSize();
    const bounds=ring.length>=3 ? ring.map(([x,y])=>[y,x]) : coords;
    if(fit && bounds.length) map.fitBounds(bounds,{padding:[24,24],maxZoom:16,animate:false});
    paintHeat();
  }
  function reset() {
    points=[]; ring=[]; drawing=false;
    request?.abort();
    map?.remove();
    map = layer = null;
    root.replaceChildren();
  }
  function init() {
    reset();
    root.innerHTML = `
      <div class="an-head"><strong>Ankara · DBSCAN</strong><small>WGS 84 / UTM 36N · EPSG:32636</small></div>
      <form>
        <label>${t('Durum','Status')}<select name="state"><option value="active">${t('Aktif','Active')}</option><option value="inactive">${t('Pasif','Inactive')}</option><option value="all">${t('Tümü','All')}</option></select></label>
        <label>${t('Olay türü','Event type')}<select name="type"><option value="">${t('Tümü','All')}</option></select></label>
        <label>${t('Başlangıç','From')}<input type="date" name="from"></label>
        <label>${t('Bitiş','To')}<input type="date" name="to"></label>
        <label>${t('Mesafe (m)','Distance (m)')}<input name="eps" type="number" required min="1" max="50000" value="2000"></label>
        <label>${t('Min. nokta','Min. points')}<input name="min" type="number" required min="1" max="500" value="3"></label>
        <button type="submit">${t('Analizi çalıştır','Run analysis')}</button>
        <button type="button" data-an="reset">${t('Sıfırla','Reset')}</button>
      </form>
      <div class="an-work">
        <div class="an-tools">
          <select data-an="mode" aria-label="${t('Harita','Map')}">
            <option value="clusters">${t('Kümeler','Clusters')}</option>
            <option value="heat">${t('Isı haritası','Heatmap')}</option>
          </select>
          <label><input data-an="hull" type="checkbox"> ${t('Küme sınırları','Convex hulls')}</label>
          <button data-an="draw">${t('Poligon çiz','Draw polygon')}</button>
          <button data-an="undo">${t('Geri al','Undo')}</button>
          <button data-an="finish">${t('Bitir','Finish')}</button>
          <button data-an="clear">${t('Alanı kaldır','Clear area')}</button>
          <button data-an="expand">${t('Tam ekran','Fullscreen')}</button>
        </div>
        <div role="status"></div>
        <div class="an-main"><div class="an-map"></div></div>
        <div class="an-key" hidden>${t('Düşük','Low')} <i></i> ${t('Yüksek · göreli yoğunluk (36 piksel)','High · relative intensity (36 pixels)')}</div>
        <div class="an-stats"></div>
      </div>
      <div class="an-tools">
        <strong>${t('Zamana göre olay sayısı','Events over time')}</strong>
        <select data-an="unit" aria-label="${t('Dönem','Interval')}">
          <option value="day">${t('Günlük','Daily')}</option>
          <option value="week">${t('Haftalık · Pazartesi','Weekly · Monday')}</option>
          <option value="month">${t('Aylık','Monthly')}</option>
        </select>
        <button data-an="csv">CSV ↓</button><button data-an="geojson">GeoJSON ↓</button>
      </div>
      <div class="an-series"></div>
      <div class="an-bars"></div>
      <small>${t('Küme dışı noktalar gri renktedir. Tarihler Türkiye saatine göredir.','Noise points appear in grey. Dates use Türkiye time.')}</small>`;
    el('form').onsubmit = e => { e.preventDefault(); if(!drawing) load(); };
    el('form').oninput = () => {
      request?.abort(); allowExports(false);
      el('[role=status]').textContent = t('Yeni filtreleri uygulamak için analizi çalıştır.','Run analysis to apply your changes.');
    };
    map = L.map(el('.an-map'),{preferCanvas:true}).setView([39.94,32.84],10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    startTools();
    load();
  }
  function bars(parent, label, groups, total, isCluster) {
    const h = document.createElement('h4');
    h.textContent = label;
    const box=document.createElement('div');
    parent.append(box); box.append(h);
    for (const [key,count] of groups) {
      const row = document.createElement('button');
      row.type='button';
      row.onclick=()=>{
        if(isCluster){
          const bounds=points.filter(p=>p.cluster===key).map(p=>[p.lat,p.lon]);
          if(bounds.length) map.fitBounds(bounds,{padding:[30,30],maxZoom:16});
          el('.an-map').scrollIntoView({block:'center'});
        } else {
          el('[name=type]').value=key;
          el('form').requestSubmit();
          root.scrollIntoView({block:'start'});
        }
      };
      const value = document.createElement('b');
      value.textContent = count;
      row.append(value, isCluster ? title(key) : name(points.find(p=>p.type===key)));
      const line = document.createElement('i');
      line.style.width = (100 * count / total) + '%';
      line.style.background = isCluster ? color(key) : '#128879';
      row.append(line);
      box.append(row);
    }
  }
  function render(rows,km2=null) {
    points=rows;
    allowExports(points.length>0);
    plot(true);
    timeline();
    const {groups,noise,clusters,clustered} = summarizeEvents(points);
    const types = new Map();
    for (const p of points) types.set(p.type,(types.get(p.type)||0)+1);
    const stats = el('.an-stats');
    stats.replaceChildren();
    const metrics = [[t('Seçili nokta','Selected points'),points.length],
      [t('Küme sayısı','Clusters'),clusters],
      [t('Kümelenen','Clustered'),clustered],[title(null),noise]];
    if(km2>0) metrics.push([t('Alan (km²)','Area (km²)'),+km2.toPrecision(4)], [t('Olay/km²','Events/km²'),+(points.length/km2).toPrecision(4)]);
    for (const [label,count] of metrics) {
      const card = document.createElement('div'), number = document.createElement('strong');
      number.textContent = count;
      card.append(label, number);
      stats.append(card);
    }
    const panel = el('.an-bars');
    panel.replaceChildren();
    if (points.length) {
      bars(panel,t('Olay türleri','Event types'),types,points.length,false);
      bars(panel,t('Küme dağılımı','Cluster sizes'),[...groups].sort(([a],[b])=>(a??Infinity)-(b??Infinity)),points.length,true);
    }
  }
  async function load() {
    if(drawing) return;
    request?.abort();
    request = new AbortController();
    const {signal} = request;
    const status = el('[role=status]');
    const params = new URLSearchParams(new FormData(el('form')));
    if(ring.length) params.set('area',JSON.stringify(ring));
    status.textContent = t('Hesaplanıyor…','Computing…');
    render([]);
    try {
      const response = await fetch('/api/admin/analytics?' + params,{signal,cache:'no-store'});
      if(response.status===400) {
        const body=await response.json();
        if(!signal.aborted) say(body.error==='invalid_area'?t('Geçersiz poligon. Kesişmeyen kenarlarla yeniden çiz.','Invalid polygon. Redraw without crossings.'):t('Tarih aralığı ve parametreleri kontrol et.','Check dates and parameters.'));
        return;
      }
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const {points,types,km2} = await response.json();
      if (signal.aborted) return;
      const select = el('[name=type]');
      select.length = 1;
      types.forEach(item => select.add(new Option(name(item),item.id)));
      select.value = params.get('type');
      render(points,km2);
      status.textContent = points.length ? '' : t('Eşleşen nokta yok.','No matching points.');
    } catch (error) {
      if (!signal.aborted) status.textContent = t('Analiz başarısız. Filtreleri ve oturumu kontrol et. ','Check filters and login. ') + error.message;
    }
  }
  function localize() {
    tab.textContent = t('Analizler','Analytics');
    if (root.classList.contains('active') && root.offsetWidth) init();
    else reset();
  }
  tab.addEventListener("click", () => requestAnimationFrame(() => {
    if (!root.classList.contains('active')) return;
    if (!map) init(); else load();
  }));
  window.addEventListener('languagechange',localize);
  document.querySelector('#btn-logout')?.addEventListener('click',reset);
  localize();
})();
