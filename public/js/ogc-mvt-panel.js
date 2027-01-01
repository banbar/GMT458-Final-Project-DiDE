// public/js/ogc-mvt-panel.js
// Peer-Friendly Interactive OGC API - Features & PostGIS Vector Tiles (MVT) Explorer.
// Features:
//   1) One-click "Fly to Beytepe & Enable Fast PostGIS MVT Map" button
//   2) One-click Live Side-by-Side Speed & Payload Benchmark (Legacy GeoJSON vs PostGIS MVT)
//   3) Copyable QGIS OGC API - Features & TileJSON 3.0 URLs + live cache telemetry
//   4) Developer link to OpenAPI 3.0 / Swagger UI (/api/docs)

(function () {
  'use strict';

  const BEYTEPE_CENTER = [39.8701, 32.7335];
  let mvtLayer = null;
  let mvtActive = false;

  function getMainMap() {
    return window.__dideMainMap || (typeof map !== 'undefined' ? map : null);
  }

  function showToast(msg, type) {
    if (typeof toast === 'function') {
      try { toast(msg, type || 'info'); return; } catch {}
    }
    console.log('[DiDE-OGC]', msg);
  }

  function enableMvtAndFlyToCampus() {
    const m = getMainMap();
    if (!m || typeof L === 'undefined') {
      showToast('Harita henüz hazır değil.', 'warning');
      return;
    }
    m.setView(BEYTEPE_CENTER, 15, { animate: true });
    if (!mvtActive) toggleMvtLayer();
    const modal = document.getElementById('ogc-mvt-modal');
    if (modal) modal.classList.remove('show');
    showToast('Beytepe Kampüsü’ne odaklanıldı — turkuaz PostGIS MVT noktalarına tıklayabilirsiniz!', 'success');
  }

  function toggleMvtLayer() {
    const m = getMainMap();
    if (!m || typeof L === 'undefined') {
      showToast('Harita henüz yüklenmedi.', 'warning');
      return;
    }
    if (!L.vectorGrid || typeof L.vectorGrid.protobuf !== 'function') {
      showToast('VectorGrid eklentisi yüklenemedi (çevrimdışı mısınız?).', 'warning');
      return;
    }

    if (mvtActive && mvtLayer) {
      m.removeLayer(mvtLayer);
      mvtLayer = null;
      mvtActive = false;
      updateMvtToggleUI();
      showToast('PostGIS Vektör Karo (MVT) katmanı kapatıldı.', 'info');
      return;
    }

    mvtLayer = L.vectorGrid.protobuf('/api/tiles/events/{z}/{x}/{y}.mvt', {
      interactive: true,
      maxNativeZoom: 18,
      vectorTileLayerStyles: {
        events: function () {
          return {
            radius: 8,
            fill: true,
            fillColor: '#06b6d4',
            fillOpacity: 0.88,
            color: '#0e7490',
            weight: 2.5,
          };
        },
      },
      getFeatureId: function (f) {
        return f.properties && f.properties.event_id;
      },
    });

    mvtLayer.on('click', function (e) {
      const p = (e.layer && e.layer.properties) || {};
      const safe = (v) => String(v ?? '—').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
      L.popup()
        .setLatLng(e.latlng)
        .setContent(
          `<div style="min-width:200px;font-size:12.5px;">
            <div style="font-weight:700;color:#0e7490;">&#9889; PostGIS Vektör Karo (MVT) #${safe(p.event_id)}</div>
            <div style="margin-top:4px;"><strong>Tür:</strong> ${safe(p.event_type)}</div>
            <div><strong>Açıklama:</strong> ${safe(p.description)}</div>
            <div><strong>Onay (Agree):</strong> ${safe(p.num_agrees)}</div>
            <div style="font-size:11px;color:#6b7280;margin-top:4px;">Doğrudan PostGIS ST_AsMVT ile üretildi</div>
          </div>`
        )
        .openOn(m);
    });

    mvtLayer.addTo(m);
    mvtActive = true;
    updateMvtToggleUI();
    refreshTelemetry();
  }

  function updateMvtToggleUI() {
    const toggleBtn = document.getElementById('ogc-toggle-mvt-btn');
    if (toggleBtn) {
      toggleBtn.textContent = mvtActive ? 'PostGIS MVT Katmanını Kapat' : 'PostGIS MVT Katmanını Aç';
      toggleBtn.classList.toggle('danger', mvtActive);
    }
  }

  async function runLiveBenchmark() {
    const box = document.getElementById('ogc-bench-box');
    const btn = document.getElementById('ogc-run-bench-btn');
    if (!box) return;
    if (btn) btn.disabled = true;
    box.innerHTML = '<div style="font-size:12.5px;color:#6b7280;">Canlı sunucuda Eski Yöntem (GeoJSON) ile Yeni Yöntem (PostGIS MVT) karşılaştırılıyor…</div>';

    try {
      const t1 = performance.now();
      const rLegacy = await fetch('/api/events_all', { cache: 'no-store' });
      const bLegacy = await rLegacy.arrayBuffer();
      const msLegacy = Math.max(1, Math.round(performance.now() - t1));
      const kbLegacy = (bLegacy.byteLength / 1024).toFixed(2);

      // Warm + measure PostGIS MVT tile
      const t2 = performance.now();
      const rMvt = await fetch('/api/tiles/events/12/2420/1552.mvt', { cache: 'no-store' });
      const bMvt = await rMvt.arrayBuffer();
      const msMvt = Math.max(1, Math.round(performance.now() - t2));
      const kbMvt = (bMvt.byteLength / 1024).toFixed(2);
      const cacheState = rMvt.headers.get('x-tile-cache') || 'OK';

      const savedPct = bLegacy.byteLength > 0
        ? Math.max(0, Math.round((1 - bMvt.byteLength / bLegacy.byteLength) * 100))
        : 0;
      const maxBytes = Math.max(bLegacy.byteLength, bMvt.byteLength, 1);
      const wLegacy = Math.max(12, Math.round((bLegacy.byteLength / maxBytes) * 100));
      const wMvt = Math.max(8, Math.round((bMvt.byteLength / maxBytes) * 100));

      box.innerHTML = `
        <div style="border:1px solid #bae6fd;background:rgba(6,182,212,.06);border-radius:10px;padding:10px 12px;font-size:12.5px;">
          <div style="font-weight:700;color:#0e7490;margin-bottom:8px;">
            ⚡ Canlı Sonuç: PostGIS MVT, Eski GeoJSON’a Göre <u>%${savedPct} Daha Küçük Veri</u> Aktardı!
          </div>
          <div style="margin-bottom:6px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;">
              <span>🐢 Eski Yöntem (Tüm JSON — <code>/api/events_all</code>)</span>
              <strong>${kbLegacy} KB &bull; ${msLegacy} ms</strong>
            </div>
            <div style="height:10px;background:#e5e7eb;border-radius:999px;overflow:hidden;margin-top:3px;">
              <div style="height:100%;width:${wLegacy}%;background:#ef4444;border-radius:999px;"></div>
            </div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;">
              <span>🚀 Yeni Yöntem (PostGIS MVT — <code>ST_AsMVT</code> • Cache: ${cacheState})</span>
              <strong>${kbMvt} KB &bull; ${msMvt} ms</strong>
            </div>
            <div style="height:10px;background:#e5e7eb;border-radius:999px;overflow:hidden;margin-top:3px;">
              <div style="height:100%;width:${wMvt}%;background:#06b6d4;border-radius:999px;"></div>
            </div>
          </div>
        </div>
      `;
      refreshTelemetry();
    } catch {
      box.innerHTML = '<div style="font-size:12px;color:#dc2626;">Hız testi yapılamadı (çevrimdışı olabilirsiniz).</div>';
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function refreshTelemetry() {
    const box = document.getElementById('ogc-telemetry-box');
    if (!box) return;
    try {
      const r = await fetch('/api/tiles/cache/stats');
      const d = await r.json();
      box.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;">
          <div style="border:1px solid var(--border,#e5e7eb);border-radius:8px;padding:7px;">
            <div style="font-size:11px;color:var(--muted,#6b7280);">Önbellek İsabeti</div>
            <div style="font-size:15px;font-weight:700;color:#0891b2;">${(d.hitRatio * 100).toFixed(1)}%</div>
          </div>
          <div style="border:1px solid var(--border,#e5e7eb);border-radius:8px;padding:7px;">
            <div style="font-size:11px;color:var(--muted,#6b7280);">Önbellekteki Karo</div>
            <div style="font-size:15px;font-weight:700;">${d.cacheEntries}</div>
          </div>
          <div style="border:1px solid var(--border,#e5e7eb);border-radius:8px;padding:7px;">
            <div style="font-size:11px;color:var(--muted,#6b7280);">Ort. PostGIS Süre</div>
            <div style="font-size:15px;font-weight:700;">${d.avgGenerationMs} ms</div>
          </div>
        </div>
      `;
    } catch {
      box.innerHTML = '<div style="font-size:12px;color:#6b7280;">Çevrimdışı modda telemetri alınamıyor.</div>';
    }
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(`${label} kopyalandı!`, 'success'));
    } else {
      window.prompt(`${label} kopyala:`, text);
    }
  }

  function injectUI() {
    const authBar = document.querySelector('header .auth');
    if (!authBar || document.getElementById('btn-ogc-mvt')) return;

    const btn = document.createElement('button');
    btn.id = 'btn-ogc-mvt';
    btn.type = 'button';
    btn.className = 'btn';
    btn.style.cssText = 'font-size:12px;padding:5px 9px;white-space:nowrap;';
    btn.textContent = '⚡ Hızlı Harita / QGIS';
    btn.title = 'PostGIS Vektör Karo (MVT) Hız Karşılaştırması & QGIS OGC API Bağlantısı';
    authBar.insertBefore(btn, authBar.firstChild);

    const origin = window.location.origin;
    const ogcUrl = `${origin}/api/ogc`;
    const tileJsonUrl = `${origin}/api/tiles/events/tilejson.json`;
    const docsUrl = `${origin}/api/docs`;

    const modal = document.createElement('div');
    modal.id = 'ogc-mvt-modal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="box" style="max-width:570px;padding:16px;max-height:90vh;overflow:auto;">
        <div class="head">
          <h4 style="margin:0;font-size:16px;">⚡ Hızlı Harita (PostGIS MVT) &amp; QGIS OGC Bağlantısı</h4>
          <button type="button" id="ogc-modal-close" class="btn ghost" style="padding:4px 10px;">✕</button>
        </div>
        <p style="font-size:12.5px;color:var(--muted,#6b7280);margin:0 0 12px;">
          Harita verilerini ağır ham JSON yerine <strong>PostGIS Vektör Karoları (<code>ST_AsMVT</code>)</strong> ile çok daha hızlı yükleyin ve <strong>GeoServer kurmadan</strong> doğrudan <strong>QGIS</strong>’e bağlanın.
        </p>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" id="ogc-fly-campus-btn" class="btn primary">🗺️ Beytepe’ye Git &amp; MVT Katmanını Aç</button>
          <button type="button" id="ogc-run-bench-btn" class="btn ghost">⚡ Canlı Hız Testi Yap (Eski vs. Yeni)</button>
          <button type="button" id="ogc-toggle-mvt-btn" class="btn ghost">PostGIS MVT Katmanını Aç</button>
        </div>

        <div id="ogc-bench-box" style="margin-bottom:12px;"></div>

        <div style="font-size:12px;display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          <div>
            <div style="font-weight:600;margin-bottom:2px;">QGIS Bağlantı Adresi (OGC API – Features — GeoServer gerekmez)</div>
            <div style="display:flex;gap:6px;">
              <input type="text" readonly value="${ogcUrl}" style="flex:1;font-size:12px;padding:5px 8px;" />
              <button type="button" class="btn ghost ogc-copy-btn" data-val="${ogcUrl}" data-lbl="QGIS OGC Adresi" style="font-size:12px;">Kopyala</button>
            </div>
          </div>
          <div>
            <div style="font-weight:600;margin-bottom:2px;">PostGIS Vektör Karo Manifesti (TileJSON 3.0)</div>
            <div style="display:flex;gap:6px;">
              <input type="text" readonly value="${tileJsonUrl}" style="flex:1;font-size:12px;padding:5px 8px;" />
              <button type="button" class="btn ghost ogc-copy-btn" data-val="${tileJsonUrl}" data-lbl="TileJSON Adresi" style="font-size:12px;">Kopyala</button>
            </div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-weight:600;font-size:12px;">Canlı Sunucu Karo Telemetrisi</span>
          <a href="${docsUrl}" target="_blank" rel="noopener" style="font-size:11.5px;color:#0891b2;text-decoration:none;">Geliştirici API Dokümantasyonu (Swagger) &rarr;</a>
        </div>
        <div id="ogc-telemetry-box"></div>
      </div>
    `;
    document.body.appendChild(modal);

    btn.addEventListener('click', () => {
      modal.classList.add('show');
      refreshTelemetry();
    });
    document.getElementById('ogc-modal-close').addEventListener('click', () => modal.classList.remove('show'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('show'); });
    document.getElementById('ogc-fly-campus-btn').addEventListener('click', enableMvtAndFlyToCampus);
    document.getElementById('ogc-toggle-mvt-btn').addEventListener('click', toggleMvtLayer);
    document.getElementById('ogc-run-bench-btn').addEventListener('click', runLiveBenchmark);
    modal.querySelectorAll('.ogc-copy-btn').forEach((b) => {
      b.addEventListener('click', () => copyText(b.getAttribute('data-val'), b.getAttribute('data-lbl')));
    });
  }

  window.addEventListener('DOMContentLoaded', injectUI);
  window.DiDeOgcMvt = { toggleMvtLayer, enableMvtAndFlyToCampus, runLiveBenchmark, refreshTelemetry };
})();
