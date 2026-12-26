(() => {
  'use strict';
  const palette = ['#0063b1','#bc3600','#008258','#7637b1','#b31962','#907300'];
  const color = id => id == null ? '#525968' : palette[id%palette.length];

  // Relative density at the current scale. Each report adds one radial kernel.
  function heat(map, points) {
    const canvas = L.DomUtil.create('canvas','leaflet-zoom-hide',map.getPanes().overlayPane);
    canvas.style.pointerEvents='none';
    function draw(){
      const size=map.getSize();
      canvas.width=size.x;
      canvas.height=size.y;
      L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]));
      const ctx=canvas.getContext('2d');
      for(const p of points){
        const {x,y}=map.latLngToContainerPoint(p);
        if(x < -32 || y < -32 || x>size.x+32 || y>size.y+32) continue;
        const g=ctx.createRadialGradient(x,y,0,x,y,32);
        g.addColorStop(0,'rgba(0,0,0,.24)');
        g.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=g;
        ctx.fillRect(x-32,y-32,64,64);
      }
      const img=ctx.getImageData(0,0,size.x,size.y);
      const stops=[[34,91,230],[23,200,214],[255,219,70],[219,33,65]];
      for(let i=0;i<img.data.length;i+=4){
        const a=img.data[i+3];
        if(!a) continue;
        const v=Math.min(2.999,a/79), j=Math.floor(v);
        for(let ch=0;ch<3;ch++) img.data[i+ch]=stops[j][ch]+(v-j)*(stops[j+1][ch]-stops[j][ch]);
        img.data[i+3]=Math.min(218,a*3);
      }
      ctx.putImageData(img,0,0);
    }
    map.on('moveend resize',draw);
    draw();
    return () => { map.off('moveend resize',draw); canvas.remove(); };
  }

  const tr=()=>String(window.getLanguage?.() || 'tr').toLowerCase()==='tr';
  window.attachSpatialAnalysis = host => {
    const button=document.createElement('button');
    button.type='button';
    button.className='btn ghost';
    const update=()=>{button.textContent=tr()?'Analiz':'Analysis';};
    update();
    host.insertBefore(button,host.querySelector('#sup-btn-admin'));
    button.id='spatial-launch';
    button.refreshLabel=update;
    button.onclick=openAnalysis;
  };

  function openAnalysis(){
    if(document.getElementById('spatial-dialog')) return;
    const turkish=tr(), t=(a,b)=>turkish?a:b;
    const d=document.createElement('dialog');
    d.id='spatial-dialog';
    d.setAttribute('aria-labelledby','sp-title');
    d.innerHTML=`
      <div class="sp-head"><strong id="sp-title">Beytepe · ${t('Mekânsal analiz','Spatial analysis')}</strong>
      <button type="button" class="sp-close" aria-label="${t('Kapat','Close')}">×</button></div>
      <div class="sp-body"><aside>
      <form>
        <label class="full">${t('Olay türü','Event type')}<select name="type"><option value="0">${t('Tümü','All')}</option></select></label>
        <label class="full">${t('Dönem','Period')}<select name="days"><option value="0">${t('Tüm tarihler','All dates')}</option>
        ${[7,30,90].map(n=>`<option value="${n}">${t('Son '+n+' gün','Last '+n+' days')}</option>`).join('')}</select></label>
        <label>EPS (m)<input name="eps" type="number" value="25" min="1" max="500" required></label>
        <label>MinPts<input name="min" type="number" value="5" min="2" max="100" required></label>
        <button class="full" type="submit">${t('Analizi çalıştır','Run analysis')}</button>
      </form>
      <label>${t('Harita','Map')}<select class="sp-mode"><option>DBSCAN</option><option>${t('Isı haritası','Heatmap')}</option></select></label>
      <div role="status"></div><div class="sp-legend"></div>
      <div class="sp-note">${t('Tüm aktif bildirimler · Katman seçiminden bağımsız','All active reports · Independent of layer visibility')}<br>WGS 84 / UTM 36N · EPSG 32636</div>
      </aside><div class="sp-map"></div></div>`;
    document.body.appendChild(d);
    const find=s=>d.querySelector(s), form=find('form'), status=find('[role=status]');
    const legend=find('.sp-legend'), mode=find('.sp-mode');
    d.showModal();
    const view=L.map(find('.sp-map'),{maxZoom:19}).setView([39.8684,32.7349],16);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    }).addTo(view);
    const layer=L.layerGroup().addTo(view);
    const resize=new ResizeObserver(()=>view.invalidateSize());
    resize.observe(find('.sp-map'));
    let points=[], clearHeat, pending;
    find('.sp-close').onclick=()=>d.close();
    d.onclose=()=>{pending?.abort();resize.disconnect();clearHeat?.();view.remove();d.remove();};
    function render(){
      layer.clearLayers();
      clearHeat?.();clearHeat=null;
      legend.replaceChildren();
      if(!points.length) return;
      const counts=new Map();
      for(const p of points) counts.set(p.cid,(counts.get(p.cid)||0)+1);
      const noise=counts.get(null)||0;
      counts.delete(null);
      const label=id=>id===null?t('Küme dışı','Noise'):t('Küme ','Cluster ')+(id+1);
      status.innerHTML=`<div class="sp-stats"><span>${t('Nokta','Points')}<b>${points.length}</b></span><span>${t('Küme','Clusters')}<b>${counts.size}</b></span><span>${label(null)}<b>${noise}</b></span></div>`;
      if(mode.selectedIndex===1){
        clearHeat=heat(view,points);
        legend.innerHTML=`<div class="sp-ramp"></div>${t('Düşük → Yüksek yoğunluk','Low → High density')}<div class="sp-note">${t('32 piksel yarıçap · Yoğunluk yakınlaştırmaya göre değişir. Sayılar DBSCAN sonucudur.','32 px radius · Density varies with zoom. Counts show DBSCAN results.')}</div>`;
        return;
      }
      for(const [id,n] of [...counts,[null,noise]]){
        const row=document.createElement('div');row.className='sp-key';
        row.innerHTML=`<i style="background:${color(id)}"></i>${label(id)} · ${n}`;
        legend.appendChild(row);
      }
      for(const p of points){
        const tip=document.createElement('span');
        tip.textContent='#'+p.id+' · '+(turkish?p.label:p.en||p.label)+' · '+label(p.cid);
        L.circleMarker(p,{radius:p.cid===null?5:7,weight:1.5,color:'#fff',fillColor:color(p.cid),fillOpacity:.94})
          .bindTooltip(tip).addTo(layer);
      }
    }
    async function run(){
      pending?.abort();
      const controller=pending=new AbortController();
      points=[];render();
      status.textContent=t('Hesaplanıyor…','Computing…');
      try{
        const args=new URLSearchParams(new FormData(form));
        const r=await fetch('/api/admin/spatial-analysis?'+args,{signal:controller.signal,credentials:'same-origin'});
        if(!r.ok) throw Error('HTTP '+r.status);
        const data=await r.json();
        if(controller.signal.aborted) return;
        const field=form.elements.namedItem('type');
        field.length=1;
        for(const item of data.types) field.add(new Option(turkish?item.name:item.en||item.name,item.id));
        field.value=args.get('type');
        if(data.n>5000){status.textContent=t('5000 nokta sınırı aşıldı. Filtreleri daraltın.','Over 5,000 points. Narrow the filters.');return;}
        points=data.points;
        if(!points.length){status.textContent=t('Kayıt bulunamadı.','No matching reports.');return;}
        view.fitBounds(points.map(p=>[p.lat,p.lng]),{padding:[36,36],maxZoom:18,animate:false});
        render();
      } catch(err){
        if(!controller.signal.aborted) status.textContent=t('Analiz hatası. ','Analysis failed. ')+err.message;
      }
    }
    mode.onchange=render;
    form.onsubmit=e=>{e.preventDefault();run();};
    run();
  }
})();
