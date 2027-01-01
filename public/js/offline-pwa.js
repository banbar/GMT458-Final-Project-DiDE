// public/js/offline-pwa.js
// Offline-First PWA Field Collection & IndexedDB Auto-Sync Module for DiDE.
// Intercepts /api/submit_olay when offline (or when Simulated Offline mode is enabled),
// persists queued observations in IndexedDB, renders pending amber markers on the map,
// and synchronizes them idempotently to POST /api/offline/sync once back online.

(function () {
  'use strict';

  const DB_NAME = 'DiDeOfflineFieldDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'pending_observations';
  const SIM_STORAGE_KEY = 'dide_simulate_offline';

  let dbPromise = null;
  let pendingMarkersLayer = null;
  let syncing = false;
  let deferredInstallPrompt = null;

  function isSimulatedOffline() {
    try { return localStorage.getItem(SIM_STORAGE_KEY) === '1'; } catch { return false; }
  }
  function setSimulatedOffline(flag) {
    try { localStorage.setItem(SIM_STORAGE_KEY, flag ? '1' : '0'); } catch {}
    updateStatusBadge();
  }
  function isEffectivelyOffline() {
    return !navigator.onLine || isSimulatedOffline();
  }

  function generateUUID() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'client_uuid' });
          store.createIndex('captured_at', 'captured_at', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function queueAdd(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function queueAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function queueRemove(uuid) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(uuid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function getMainMap() {
    return window.__dideMainMap || (typeof map !== 'undefined' ? map : null);
  }

  function showToast(msg, type) {
    if (typeof toast === 'function') {
      try { toast(msg, type || 'info'); return; } catch {}
    }
    console.log('[DiDE-PWA]', msg);
  }

  async function renderPendingMarkers() {
    const m = getMainMap();
    if (!m || typeof L === 'undefined') return;
    if (!pendingMarkersLayer) {
      pendingMarkersLayer = L.layerGroup().addTo(m);
    }
    pendingMarkersLayer.clearLayers();
    const items = await queueAll();
    items.forEach((item) => {
      if (!Number.isFinite(Number(item.latitude)) || !Number.isFinite(Number(item.longitude))) return;
      const marker = L.circleMarker([Number(item.latitude), Number(item.longitude)], {
        radius: 9,
        color: '#b45309',
        weight: 2.5,
        dashArray: '4 3',
        fillColor: '#f59e0b',
        fillOpacity: 0.78,
      });
      const safeDesc = String(item.description || '—').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
      marker.bindPopup(
        `<div style="min-width:180px;">
          <div style="font-weight:700;color:#b45309;">&#9203; Offline Queue (Pending Sync)</div>
          <div style="font-size:12px;margin-top:4px;"><strong>Coords:</strong> ${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}</div>
          <div style="font-size:12px;"><strong>Desc:</strong> ${safeDesc}</div>
          <div style="font-size:11px;color:#6b7280;margin-top:4px;">Captured: ${new Date(item.captured_at).toLocaleString()}</div>
        </div>`
      );
      marker.addTo(pendingMarkersLayer);
    });
  }

  // Intercept fetch for /api/submit_olay and /api/upload/photo when offline
  const nativeFetch = window.fetch.bind(window);
  window.__didePendingPhotoDataUrl = null;

  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();

    // Queue photo dataUrl in memory if offline
    if (method === 'POST' && urlStr.includes('/api/upload/photo') && isEffectivelyOffline()) {
      try {
        if (init && typeof init.body === 'string') {
          const parsed = JSON.parse(init.body);
          if (parsed && parsed.dataUrl) {
            window.__didePendingPhotoDataUrl = parsed.dataUrl;
            return new Response(
              JSON.stringify({ ok: true, urls: ['offline://pending-photo'], url: 'offline://pending-photo', offline: true }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
        }
      } catch {}
    }

    // Intercept event submission when offline or when network throws
    if (method === 'POST' && urlStr.includes('/api/submit_olay')) {
      const tryQueueOffline = async () => {
        let payload = {};
        try { payload = JSON.parse((init && init.body) || '{}'); } catch {}
        const record = {
          client_uuid: generateUUID(),
          latitude: parseFloat(payload.latitude),
          longitude: parseFloat(payload.longitude),
          event_type: payload.event_type ?? null,
          description: payload.description ?? null,
          direction: payload.direction ?? null,
          photo_data_url: window.__didePendingPhotoDataUrl || null,
          captured_at: new Date().toISOString(),
        };
        window.__didePendingPhotoDataUrl = null;
        await queueAdd(record);
        await updateStatusBadge();
        await renderPendingMarkers();
        registerBackgroundSync();
        showToast('Offline mode: Observation saved locally & queued for auto-sync.', 'info');
        return new Response(
          JSON.stringify({
            success: true,
            offline_queued: true,
            event_id: `OFFLINE-${record.client_uuid.slice(0, 6)}`,
            client_uuid: record.client_uuid,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      };

      if (isEffectivelyOffline()) {
        return tryQueueOffline();
      }
      try {
        return await nativeFetch(input, init);
      } catch (networkErr) {
        return tryQueueOffline();
      }
    }

    return nativeFetch(input, init);
  };

  function registerBackgroundSync() {
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      navigator.serviceWorker.ready
        .then((reg) => reg.sync.register('dide-offline-sync'))
        .catch(() => {});
    }
  }

  async function syncQueueNow() {
    if (syncing) return { synced: 0, skipped: true };
    if (isEffectivelyOffline()) {
      showToast('Still offline — reconnect to synchronize queued observations.', 'warning');
      return { synced: 0, offline: true };
    }
    const items = await queueAll();
    if (!items.length) {
      await updateStatusBadge();
      return { synced: 0, empty: true };
    }

    syncing = true;
    await updateStatusBadge();
    try {
      const resp = await nativeFetch('/api/offline/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ observations: items }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 401) {
        showToast('Please sign in to DiDE to sync your offline observations.', 'warning');
        return { synced: 0, authRequired: true };
      }
      if (!resp.ok) {
        throw new Error(data.message || data.error || `HTTP ${resp.status}`);
      }

      let removed = 0;
      for (const r of data.results || []) {
        if (r.status === 'synced' || r.status === 'duplicate') {
          await queueRemove(r.client_uuid);
          removed++;
        }
      }

      await renderPendingMarkers();
      await updateStatusBadge();
      await renderDrawerList();

      if (removed > 0) {
        showToast(`Synced ${removed} offline observation(s) to PostGIS!`, 'success');
        if (typeof loadExistingEvents === 'function') {
          try { await loadExistingEvents({ publicMode: false }); } catch {}
        }
      }
      return data;
    } catch (e) {
      showToast(`Offline sync retry scheduled: ${e.message}`, 'error');
      return { synced: 0, error: e.message };
    } finally {
      syncing = false;
      await updateStatusBadge();
    }
  }

  async function updateStatusBadge() {
    const btn = document.getElementById('btn-pwa-offline');
    if (!btn) return;
    let count = 0;
    try { count = (await queueAll()).length; } catch {}
    const offline = isEffectivelyOffline();
    btn.classList.toggle('pwa-is-offline', offline);
    btn.classList.toggle('pwa-has-pending', count > 0);
    const dot = offline ? '🔴' : '🟢';
    const label = syncing
      ? 'Syncing…'
      : count > 0
      ? `${dot} Queue (${count})`
      : offline
      ? `${dot} Offline`
      : `${dot} PWA`;
    btn.textContent = label;
    btn.title = offline
      ? `Offline mode active — ${count} pending observation(s) queued in IndexedDB`
      : `Online — ${count} pending observation(s) in IndexedDB`;
  }

  async function renderDrawerList() {
    const listEl = document.getElementById('pwa-queue-list');
    const stateEl = document.getElementById('pwa-conn-state');
    const simCb = document.getElementById('pwa-sim-offline');
    if (simCb) simCb.checked = isSimulatedOffline();
    if (stateEl) {
      const off = isEffectivelyOffline();
      stateEl.textContent = off ? 'OFFLINE (Saving to IndexedDB)' : 'ONLINE (Ready to Sync)';
      stateEl.style.color = off ? '#dc2626' : '#16a34a';
    }
    if (!listEl) return;
    const items = await queueAll();
    if (!items.length) {
      listEl.innerHTML = '<div style="color:#6b7280;font-size:13px;padding:8px 0;">No pending offline observations in IndexedDB.</div>';
      return;
    }
    listEl.innerHTML = items
      .map(
        (it) => `
      <div style="border:1px solid var(--border,#e5e7eb);border-radius:8px;padding:8px 10px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="font-size:12px;">
          <div><strong>(${Number(it.latitude).toFixed(5)}, ${Number(it.longitude).toFixed(5)})</strong> ${it.photo_data_url ? '📷' : ''}</div>
          <div style="color:var(--muted,#6b7280);">${String(it.description || 'No description').replace(/[<>&]/g, '')}</div>
          <div style="font-size:11px;color:var(--muted,#6b7280);">${new Date(it.captured_at).toLocaleString()}</div>
        </div>
        <button type="button" class="btn ghost pwa-del-btn" data-uuid="${it.client_uuid}" style="font-size:11px;padding:4px 8px;">Remove</button>
      </div>`
      )
      .join('');
    listEl.querySelectorAll('.pwa-del-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        await queueRemove(b.getAttribute('data-uuid'));
        await renderPendingMarkers();
        await updateStatusBadge();
        await renderDrawerList();
      });
    });
  }

  function injectUI() {
    const authBar = document.querySelector('header .auth');
    if (!authBar || document.getElementById('btn-pwa-offline')) return;

    const btn = document.createElement('button');
    btn.id = 'btn-pwa-offline';
    btn.type = 'button';
    btn.className = 'btn';
    btn.style.cssText = 'font-size:12px;padding:5px 9px;white-space:nowrap;';
    btn.textContent = '🟢 PWA';
    authBar.insertBefore(btn, authBar.firstChild);

    const modal = document.createElement('div');
    modal.id = 'pwa-offline-modal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="box" style="max-width:520px;padding:16px;">
        <div class="head">
          <h4 style="margin:0;font-size:16px;">Offline-First PWA Field Queue</h4>
          <button type="button" id="pwa-modal-close" class="btn ghost" style="padding:4px 10px;">✕</button>
        </div>
        <div style="font-size:13px;margin-bottom:10px;">
          Connection Status: <strong id="pwa-conn-state">ONLINE</strong>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:12px;cursor:pointer;">
          <input type="checkbox" id="pwa-sim-offline" />
          <span><strong>Simulate Offline Field Mode</strong> (queues new observations in IndexedDB for demo/testing)</span>
        </label>
        <div id="pwa-queue-list" style="max-height:240px;overflow:auto;margin-bottom:12px;"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:8px;">
            <button type="button" id="pwa-sync-now" class="btn primary">Sync Queue Now</button>
            <button type="button" id="pwa-install-btn" class="btn ghost hidden">Install App (PWA)</button>
          </div>
          <span style="font-size:11px;color:var(--muted,#6b7280);">Idempotent UUID Sync • Service Worker</span>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    btn.addEventListener('click', async () => {
      await renderDrawerList();
      modal.classList.add('show');
    });
    document.getElementById('pwa-modal-close').addEventListener('click', () => modal.classList.remove('show'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('show'); });
    document.getElementById('pwa-sync-now').addEventListener('click', () => syncQueueNow());
    document.getElementById('pwa-sim-offline').addEventListener('change', (e) => {
      setSimulatedOffline(e.target.checked);
      renderDrawerList();
    });
    document.getElementById('pwa-install-btn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById('pwa-install-btn').classList.add('hidden');
    });
  }

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('[DiDE-PWA] SW registration warning:', err.message);
      });
    });
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'DIDE_TRIGGER_OFFLINE_SYNC') {
        syncQueueNow();
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById('pwa-install-btn');
    if (installBtn) installBtn.classList.remove('hidden');
  });

  window.addEventListener('online', () => {
    updateStatusBadge();
    renderDrawerList();
    if (!isSimulatedOffline()) {
      setTimeout(() => syncQueueNow(), 800);
    }
  });
  window.addEventListener('offline', () => {
    updateStatusBadge();
    renderDrawerList();
    showToast('Connection lost — field observations will be cached offline.', 'warning');
  });

  window.addEventListener('DOMContentLoaded', () => {
    injectUI();
    updateStatusBadge();
    setTimeout(renderPendingMarkers, 1500);
  });

  // Expose public helper for testing/console inspection
  window.DiDeOfflinePWA = {
    queueAll,
    syncQueueNow,
    setSimulatedOffline,
    isEffectivelyOffline,
  };
})();
