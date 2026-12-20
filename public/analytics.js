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
  function reset() {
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
        <label>${t('Olay türü','Event type')}<select name="type"><option value="">${t('Tümü','All')}</option></select></label>
        <label>${t('Başlangıç','From')}<input type="date" name="from"></label>
        <label>${t('Bitiş','To')}<input type="date" name="to"></label>
        <label>${t('Mesafe (m)','Distance (m)')}<input name="eps" type="number" required min="1" max="50000" value="2000"></label>
        <label>${t('Min. nokta','Min. points')}<input name="min" type="number" required min="1" max="500" value="3"></label>
        <button type="submit">${t('Analizi çalıştır','Run analysis')}</button>
      </form>
      <div role="status"></div>
      <div class="an-stats"></div>
      <div class="an-main"><div class="an-map"></div><div class="an-bars"></div></div>
      <small>${t('Küme dışı noktalar gri renktedir. Tarihler Türkiye saatine göredir.','Noise points appear in grey. Dates use Türkiye time.')}</small>`;
    el('form').onsubmit = e => { e.preventDefault(); load(); };
    el('form').oninput = () => {
      request?.abort();
      el('[role=status]').textContent = t('Yeni filtreleri uygulamak için analizi çalıştır.','Run analysis to apply your changes.');
    };
    map = L.map(el('.an-map'),{preferCanvas:true}).setView([39.94,32.84],10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    load();
  }
  function bars(parent, label, groups, total, isCluster) {
    const h = document.createElement('h4');
    h.textContent = label;
    parent.append(h);
    for (const [key,count] of groups) {
      const row = document.createElement('div');
      const value = document.createElement('b');
      value.textContent = count;
      row.append(value, isCluster ? title(key) : key);
      const line = document.createElement('i');
      line.style.width = (100 * count / total) + '%';
      line.style.background = isCluster ? color(key) : '#128879';
      row.append(line);
      parent.append(row);
    }
  }
  function render(points) {
    const {groups,noise,clusters,clustered} = summarizeEvents(points);
    const types = new Map(), coords = [];
    layer.clearLayers();
    for (const p of points) {
      types.set(name(p),(types.get(name(p))||0)+1);
      const pos = [p.lat,p.lon];
      coords.push(pos);
      const tip = document.createElement('span');
      tip.textContent = '#' + p.id + ' · ' + name(p) + ' · ' + title(p.cluster) + ' · ' + (p.day || '—');
      L.circleMarker(pos,{radius:p.cluster==null?5:8, color:'#fff',weight:1.5,
        fillOpacity:0.94,fillColor:color(p.cluster)}).bindTooltip(tip).addTo(layer);
    }
    map.invalidateSize();
    if (coords.length) map.fitBounds(coords,{padding:[24,24],maxZoom:16,animate:false});
    const stats = el('.an-stats');
    stats.replaceChildren();
    const metrics = [[t('Aktif nokta','Active points'),points.length],
      [t('Küme sayısı','Clusters'),clusters],
      [t('Kümelenen','Clustered'),clustered],[title(null),noise]];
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
    request?.abort();
    request = new AbortController();
    const {signal} = request;
    const status = el('[role=status]');
    const params = new URLSearchParams(new FormData(el('form')));
    status.textContent = t('Hesaplanıyor…','Computing…');
    render([]);
    try {
      const response = await fetch('/api/admin/analytics?' + params,{signal,cache:'no-store'});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const {points,types} = await response.json();
      if (signal.aborted) return;
      const select = el('select');
      select.length = 1;
      types.forEach(item => select.add(new Option(name(item),item.id)));
      select.value = params.get('type');
      render(points);
      status.textContent = points.length ? '' : t('Eşleşen aktif nokta yok.','No matching active points.');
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
