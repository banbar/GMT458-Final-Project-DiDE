/* Hotspots tab of the supervisor panel. Uses t(), escapeHtml() and getInitialMapView() from
   the i18n and app scripts; the clustering itself runs in PostGIS (lib/hotspots.js). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const COLOUR = '#c2410c';
  let hsMap = null, layer = null, result = null, status = null, lastRequest = 0;

  const typeName = x => (getLanguage() === 'en' && x.name_en) || x.name || '–';
  const day = iso => iso ? new Date(iso).toLocaleDateString(getLanguage()) : '–';

  // The status is stored as key + values so that it follows a language change.
  function setStatus(key, values) {
    status = { key, values };
    $('hs-status').textContent = key ? t(key, values) : '';
  }

  function ensureMap() {
    if (!hsMap) {
      const v = getInitialMapView();
      hsMap = L.map('hotspots-map', { minZoom: 2, maxZoom: 18, boundaryExempt: true }).setView([v.lat, v.lng], v.zoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors', boundaryExempt: true
      }).addTo(hsMap);
      layer = L.featureGroup().addTo(hsMap);
    }
    hsMap.invalidateSize();
  }

  async function loadTypes() {
    const select = $('hs-type');
    const r = await fetch('/api/event_types');
    if (!r.ok) return;
    const chosen = select.value;
    const types = (await r.json()).filter(x => x.is_point !== false);
    select.length = 1;
    for (const x of types) {
      select.add(new Option(typeName({ name: x.event_type_name, name_en: x.event_type_name_translations }), x.event_type_id));
    }
    select.value = chosen;
    if (select.selectedIndex < 0) select.value = '';
  }

  function popup(p) {
    const rows = p.types.map(x => `<li>${escapeHtml(typeName(x))}: ${x.count}</li>`).join('');
    return `<strong>#${p.rank} – ${p.count} ${escapeHtml(t('events'))}</strong><ul style="margin:6px 0 0;padding-left:18px">${rows}</ul>`;
  }

  function render(fit) {
    if (!result) return;
    const { features, summary } = result;
    layer.clearLayers();
    const body = document.querySelector('#hs-table tbody');
    body.replaceChildren();
    const most = features.length ? features[0].properties.count : 1;

    for (const f of features) {
      const p = f.properties;
      const poly = L.geoJSON(f, {
        style: { color: COLOUR, weight: 2, fillColor: COLOUR, fillOpacity: 0.15 + 0.45 * p.count / most }
      }).bindPopup(() => popup(p));
      poly.bindTooltip(`${p.rank}`, { permanent: true, direction: 'center' });
      layer.addLayer(poly);

      const tr = body.insertRow();
      tr.tabIndex = 0;
      for (const v of [p.rank, p.count, typeName(p.types[0]), p.area_ha.toLocaleString(getLanguage()), p.density_ha.toLocaleString(getLanguage()), `${day(p.first_at)} – ${day(p.last_at)}`]) {
        tr.insertCell().textContent = v;
      }
      const open = () => { hsMap.fitBounds(poly.getBounds(), { maxZoom: 16 }); poly.openPopup(); };
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
    }
    if (fit && features.length) hsMap.fitBounds(layer.getBounds(), { padding: [20, 20] });
    $('hs-download').disabled = !features.length;
    setStatus(features.length ? 'hotspotSummary' : 'hotspotNone', summary);
  }

  async function run() {
    const request = ++lastRequest;
    const q = new URLSearchParams({ eps: $('hs-eps').value, minpts: $('hs-minpts').value });
    for (const [name, id] of [['event_type', 'hs-type'], ['from', 'hs-from'], ['to', 'hs-to']]) {
      if ($(id).value) q.set(name, $(id).value);
    }
    setStatus('hotspotSearching');
    try {
      const r = await fetch(`/api/admin/hotspots?${q}`);
      const data = await r.json();
      if (request !== lastRequest) return;         // a newer search has replaced this one
      if (!r.ok) throw new Error(data.message);
      result = data;
      render(true);
    } catch (e) {
      if (request !== lastRequest) return;
      result = null;
      layer.clearLayers();
      document.querySelector('#hs-table tbody').replaceChildren();
      $('hs-download').disabled = true;
      setStatus(null);
      $('hs-status').textContent = e.message || t('error');
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(result)], { type: 'application/geo+json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `hotspots_${result.computed_at.slice(0, 10)}.geojson`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  document.querySelector('.tab-btn[data-tab="hotspots-tab"]').addEventListener('click', () => {
    setTimeout(async () => {                       // the map needs the tab to be visible first
      ensureMap();
      try { await loadTypes(); } catch (e) { console.warn('hotspot types', e); }
      if (!result) run();
    }, 0);
  });
  $('hs-form').addEventListener('submit', e => { e.preventDefault(); run(); });
  $('hs-download').addEventListener('click', download);
  window.addEventListener('languagechange', () => {
    if (!hsMap) return;
    loadTypes().catch(() => {});
    if (result) render(false);
    else if (status && status.key) setStatus(status.key, status.values);
  });
})();
