// public/js/geofence-panel.js
// Interactive Geofence Watch Zone Manager & Real-Time Spatial Alert UI for DiDE.
// Lets anyone draw/pick circular watch zones on the Leaflet map, inspect PostGIS
// ST_DWithin event counts & metric distances, subscribe via GeoRSS/GeoJSON, and
// receive instant alert banners whenever new (or offline-synced) events land inside a zone.

(function () {
  'use strict';

  const BEYTEPE_CENTER = [39.8701, 32.7335];
  let zonesLayer = null;
  let cachedZones = [];
  let pickMode = false;
  let pickedLatLng = null;
  let previewCircle = null;

  function getMainMap() {
    return window.__dideMainMap || (typeof map !== 'undefined' ? map : null);
  }

  function showToast(msg, type) {
    if (typeof toast === 'function') {
      try { toast(msg, type || 'info'); return; } catch {}
    }
    console.log('[DiDE-Geofence]', msg);
  }

  function esc(s) {
    return String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  }

  function showAlertBanner(zoneNames) {
    if (!zoneNames || !zoneNames.length) return;
    let el = document.getElementById('dide-geofence-alert-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dide-geofence-alert-banner';
      el.style.cssText =
        'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:10050;' +
        'background:#7c3aed;color:#fff;padding:12px 18px;border-radius:12px;font-size:13.5px;' +
        'box-shadow:0 10px 28px rgba(124,58,237,.45);display:flex;align-items:center;gap:12px;max-width:92vw;';
      document.body.appendChild(el);
    }
    el.innerHTML =
      `<span>🚨 <strong>Bölge Uyarısı (Geofence):</strong> Yeni gözlem <strong>${esc(zoneNames.join(', '))}</strong> izleme alanı içine düştü!</span>` +
      `<button type="button" style="background:rgba(255,255,255,.2);border:none;color:#fff;border-radius:6px;padding:3px 8px;cursor:pointer;">✕</button>`;
    el.querySelector('button').onclick = () => el.remove();
    setTimeout(() => { if (el && el.parentNode) el.remove(); }, 9000);
  }

  async function checkPointAgainstZones(lat, lng) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    try {
      const r = await fetch('/api/geofences/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: lat, longitude: lng }),
      });
      const d = await r.json();
      if (d && d.triggered && Array.isArray(d.matches) && d.matches.length) {
        showAlertBanner(d.matches.map((m) => `${m.name} (${m.distance_m} m)`));
        loadZones(true);
      }
    } catch {}
  }

  // Listen to successful event submissions & offline syncs to fire instant Geofence Alerts
  const prevFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    const resp = await prevFetch(input, init);
    if (method === 'POST' && resp.ok) {
      if (urlStr.includes('/api/submit_olay')) {
        try {
          const body = JSON.parse((init && init.body) || '{}');
          checkPointAgainstZones(Number(body.latitude), Number(body.longitude));
        } catch {}
      } else if (urlStr.includes('/api/offline/sync')) {
        try {
          const body = JSON.parse((init && init.body) || '{}');
          const first = Array.isArray(body.observations) && body.observations[0];
          if (first) checkPointAgainstZones(Number(first.latitude), Number(first.longitude));
        } catch {}
      }
    }
    return resp;
  };

  function renderZonesOnMap() {
    const m = getMainMap();
    if (!m || typeof L === 'undefined') return;
    if (!zonesLayer) zonesLayer = L.layerGroup().addTo(m);
    zonesLayer.clearLayers();

    cachedZones.forEach((z) => {
      const circle = L.circle([Number(z.latitude), Number(z.longitude)], {
        radius: Number(z.radius_m),
        color: '#7c3aed',
        weight: 2.5,
        dashArray: '6 4',
        fillColor: '#8b5cf6',
        fillOpacity: 0.14,
      });
      circle.bindPopup(
        `<div style="min-width:210px;font-size:12.5px;">
          <div style="font-weight:700;color:#6d28d9;">🛡️ ${esc(z.name)}</div>
          <div style="margin-top:4px;"><strong>Yarıçap:</strong> ${z.radius_m} metre</div>
          <div><strong>İçindeki Olay Sayısı:</strong> ${z.event_count} gözlem</div>
          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
            <a href="/api/geofences/${z.zone_id}/events" target="_blank" class="btn ghost" style="font-size:11px;text-decoration:none;">GeoJSON</a>
            <a href="/api/geofences/${z.zone_id}/georss.xml" target="_blank" class="btn ghost" style="font-size:11px;text-decoration:none;">GeoRSS</a>
          </div>
        </div>`
      );
      circle.addTo(zonesLayer);
    });
  }

  async function loadZones(redrawMap = true) {
    try {
      const r = await fetch('/api/geofences');
      const d = await r.json();
      if (d && d.ok && Array.isArray(d.zones)) {
        cachedZones = d.zones;
        if (redrawMap) renderZonesOnMap();
        renderZoneList();
      }
    } catch {}
  }

  async function inspectZoneEvents(zoneId, zoneName) {
    const box = document.getElementById('gf-zone-events-box');
    if (!box) return;
    box.innerHTML = '<div style="font-size:12px;color:#6b7280;">PostGIS ST_DWithin sorgusu çalışıyor…</div>';
    try {
      const r = await fetch(`/api/geofences/${zoneId}/events`);
      const d = await r.json();
      const feats = d.features || [];
      if (!feats.length) {
        box.innerHTML = `<div style="font-size:12px;color:#6b7280;padding:8px;border:1px dashed var(--border,#e5e7eb);border-radius:8px;">
          <strong>${esc(zoneName)}</strong> içinde şu an kayıtlı aktif olay yok.
        </div>`;
        return;
      }
      box.innerHTML = `
        <div style="border:1px solid #c4b5fd;background:rgba(139,92,246,.06);border-radius:8px;padding:10px;margin-top:8px;">
          <div style="font-size:12.5px;font-weight:700;color:#6d28d9;margin-bottom:6px;">
            📍 ${esc(zoneName)} — İçerideki ${feats.length} Olay (Mesafeye Göre)
          </div>
          <div style="max-height:150px;overflow:auto;display:flex;flex-direction:column;gap:4px;">
            ${feats
              .map((f) => {
                const p = f.properties || {};
                return `<div style="font-size:12px;display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid var(--border,#e5e7eb);padding:3px 0;">
                  <span><strong>${esc(p.event_type)}</strong> — ${esc(p.description || '—')}</span>
                  <span style="white-space:nowrap;font-weight:600;color:#7c3aed;">${p.distance_m} m</span>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      `;
    } catch {
      box.innerHTML = '<div style="font-size:12px;color:#dc2626;">Bölge olayları yüklenemedi.</div>';
    }
  }

  function renderZoneList() {
    const listEl = document.getElementById('gf-zone-list');
    if (!listEl) return;
    if (!cachedZones.length) {
      listEl.innerHTML = '<div style="font-size:12.5px;color:#6b7280;">Henüz izleme bölgesi eklenmemiş.</div>';
      return;
    }
    listEl.innerHTML = cachedZones
      .map(
        (z) => `
      <div style="border:1px solid var(--border,#e5e7eb);border-radius:10px;padding:9px 11px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:700;font-size:13px;">🛡️ ${esc(z.name)}</div>
            <div style="font-size:11.5px;color:var(--muted,#6b7280);">
              Yarıçap: <strong>${z.radius_m} m</strong> &bull; İçeride: <strong style="color:#7c3aed;">${z.event_count} olay</strong>
            </div>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn ghost gf-focus-btn" data-id="${z.zone_id}" data-lat="${z.latitude}" data-lng="${z.longitude}" data-name="${esc(z.name)}" style="font-size:11px;padding:4px 8px;">Haritada Gör &amp; Listele</button>
            <a href="/api/geofences/${z.zone_id}/georss.xml" target="_blank" class="btn ghost" style="font-size:11px;padding:4px 8px;text-decoration:none;">GeoRSS</a>
            <button type="button" class="btn danger gf-del-btn" data-id="${z.zone_id}" style="font-size:11px;padding:4px 8px;">Sil</button>
          </div>
        </div>
      </div>`
      )
      .join('');

    listEl.querySelectorAll('.gf-focus-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const m = getMainMap();
        const lat = Number(b.getAttribute('data-lat'));
        const lng = Number(b.getAttribute('data-lng'));
        if (m && Number.isFinite(lat) && Number.isFinite(lng)) {
          m.setView([lat, lng], 15, { animate: true });
        }
        inspectZoneEvents(b.getAttribute('data-id'), b.getAttribute('data-name'));
      });
    });

    listEl.querySelectorAll('.gf-del-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-id');
        await fetch(`/api/geofences/${id}`, { method: 'DELETE' });
        showToast('İzleme bölgesi silindi.', 'info');
        await loadZones(true);
      });
    });
  }

  function startMapPickMode() {
    const m = getMainMap();
    if (!m) return;
    pickMode = true;
    const modal = document.getElementById('geofence-modal');
    if (modal) modal.classList.remove('show');
    m.setView(BEYTEPE_CENTER, 15, { animate: true });

    let tip = document.getElementById('gf-pick-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'gf-pick-tip';
      tip.style.cssText =
        'position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:10040;' +
        'background:#6d28d9;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;' +
        'box-shadow:0 8px 22px rgba(0,0,0,.28);display:flex;align-items:center;gap:10px;';
      document.body.appendChild(tip);
    }
    tip.innerHTML =
      '<span>📍 İzlemek istediğiniz bölgenin merkezine haritada tıklayın…</span>' +
      '<button type="button" style="background:rgba(255,255,255,.2);border:none;color:#fff;border-radius:6px;padding:3px 8px;cursor:pointer;">İptal</button>';
    tip.querySelector('button').onclick = () => {
      pickMode = false;
      tip.remove();
    };

    const onClick = (ev) => {
      if (!pickMode) return;
      pickMode = false;
      if (tip && tip.parentNode) tip.remove();
      m.off('click', onClick);
      pickedLatLng = ev.latlng;

      const latIn = document.getElementById('gf-lat');
      const lngIn = document.getElementById('gf-lng');
      const coordLbl = document.getElementById('gf-picked-label');
      if (latIn) latIn.value = pickedLatLng.lat.toFixed(6);
      if (lngIn) lngIn.value = pickedLatLng.lng.toFixed(6);
      if (coordLbl) {
        coordLbl.textContent = `Seçilen merkez: ${pickedLatLng.lat.toFixed(5)}, ${pickedLatLng.lng.toFixed(5)}`;
        coordLbl.style.color = '#16a34a';
      }
      if (previewCircle) { try { m.removeLayer(previewCircle); } catch {} }
      const rad = Number(document.getElementById('gf-radius')?.value || 300);
      previewCircle = L.circle(pickedLatLng, { radius: rad, color: '#10b981', dashArray: '4 4', fillOpacity: 0.15 }).addTo(m);
      if (modal) modal.classList.add('show');
    };
    m.once('click', onClick);
  }

  function injectUI() {
    const authBar = document.querySelector('header .auth');
    if (!authBar || document.getElementById('btn-geofence-watch')) return;

    const btn = document.createElement('button');
    btn.id = 'btn-geofence-watch';
    btn.type = 'button';
    btn.className = 'btn';
    btn.style.cssText = 'font-size:12px;padding:5px 9px;white-space:nowrap;';
    btn.textContent = '🛡️ Bölge İzle';
    btn.title = 'Geofence İzleme Bölgeleri & Anlık Mekânsal Uyarı Sistemi (PostGIS ST_DWithin)';
    authBar.insertBefore(btn, authBar.firstChild);

    const modal = document.createElement('div');
    modal.id = 'geofence-modal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="box" style="max-width:560px;padding:16px;max-height:90vh;overflow:auto;">
        <div class="head">
          <h4 style="margin:0;font-size:16px;">🛡️ Bölge İzle — Sanal Çit (Geofence) &amp; Uyarılar</h4>
          <button type="button" id="gf-modal-close" class="btn ghost" style="padding:4px 10px;">✕</button>
        </div>
        <p style="font-size:12.5px;color:var(--muted,#6b7280);margin:0 0 12px;">
          Haritada bir ilgi alanı (çember) tanımlayın. <strong>PostGIS ST_DWithin</strong> ile içerideki tüm çevresel gözlemler metre hassasiyetiyle listelenir ve bu alana yeni bir olay (offline’dan gelenler dahil) düştüğünde anlık uyarı alırsınız.
        </p>

        <div style="border:1px solid var(--border,#e5e7eb);border-radius:10px;padding:12px;margin-bottom:12px;">
          <div style="font-weight:700;font-size:13px;margin-bottom:8px;">Yeni İzleme Bölgesi Ekle</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <input id="gf-name" type="text" placeholder="Bölge adı (örn. Kütüphane Çevresi)" style="flex:1;min-width:190px;padding:6px 9px;font-size:13px;" />
            <button type="button" id="gf-pick-map-btn" class="btn ghost" style="font-size:12px;">📍 Haritadan Merkez Seç</button>
          </div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;font-size:12.5px;">
            <label for="gf-radius" style="white-space:nowrap;">Yarıçap: <strong id="gf-radius-val">300 m</strong></label>
            <input id="gf-radius" type="range" min="50" max="2000" step="50" value="300" style="flex:1;" />
          </div>
          <input id="gf-lat" type="hidden" value="39.8701" />
          <input id="gf-lng" type="hidden" value="32.7335" />
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span id="gf-picked-label" style="font-size:11.5px;color:var(--muted,#6b7280);">Varsayılan merkez: Beytepe Kampüsü (39.8701, 32.7335)</span>
            <button type="button" id="gf-create-btn" class="btn primary" style="font-size:12.5px;">+ Bölgeyi Kaydet &amp; İzle</button>
          </div>
        </div>

        <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Aktif İzleme Bölgeleri</div>
        <div id="gf-zone-list"></div>
        <div id="gf-zone-events-box"></div>
      </div>
    `;
    document.body.appendChild(modal);

    btn.addEventListener('click', async () => {
      modal.classList.add('show');
      await loadZones(true);
    });
    document.getElementById('gf-modal-close').addEventListener('click', () => modal.classList.remove('show'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('show'); });
    document.getElementById('gf-pick-map-btn').addEventListener('click', startMapPickMode);

    const radInput = document.getElementById('gf-radius');
    const radVal = document.getElementById('gf-radius-val');
    radInput.addEventListener('input', () => {
      radVal.textContent = `${radInput.value} m`;
      if (previewCircle) previewCircle.setRadius(Number(radInput.value));
    });

    document.getElementById('gf-create-btn').addEventListener('click', async () => {
      const name = document.getElementById('gf-name').value.trim();
      const latitude = Number(document.getElementById('gf-lat').value);
      const longitude = Number(document.getElementById('gf-lng').value);
      const radius_m = Number(document.getElementById('gf-radius').value);
      if (!name) {
        showToast('Lütfen bölge için bir ad yazın.', 'warning');
        return;
      }
      const r = await fetch('/api/geofences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, latitude, longitude, radius_m }),
      });
      const d = await r.json();
      if (!r.ok) {
        showToast(d.message || 'Bölge kaydedilemedi.', 'error');
        return;
      }
      document.getElementById('gf-name').value = '';
      const m = getMainMap();
      if (previewCircle && m) { try { m.removeLayer(previewCircle); previewCircle = null; } catch {} }
      showToast(`"${name}" izleme bölgesi eklendi (${d.zone.event_count} mevcut olay)!`, 'success');
      await loadZones(true);
      if (m) m.setView([latitude, longitude], 15, { animate: true });
      inspectZoneEvents(d.zone.zone_id, d.zone.name);
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    injectUI();
    setTimeout(() => loadZones(true), 1800);
  });

  window.DiDeGeofence = { loadZones, checkPointAgainstZones };
})();
