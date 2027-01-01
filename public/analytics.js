// public/analytics.js
// Spatial Heatmap (Leaflet.heat) + Analytics Dashboard (Chart.js) for DiDE
// Self-contained module that hooks into DiDE's existing map, auth, theme, and i18n.

(function () {
  'use strict';

  const state = {
    heatmapActive: false,
    heatLayer: null,
    heatPoints: [],
    heatTimestamps: [],
    radius: 28,
    blur: 20,
    maxOpacity: 0.85,
    weightMode: 'uniform', // 'uniform' | 'agrees'
    hideMarkers: false,
    timeFraction: 1, // 0..1 for temporal playback
    playTimer: null,
    charts: {
      category: null,
      timeline: null,
    },
    filters: {
      event_type_id: '',
      start_date: '',
      end_date: '',
      weight: 'uniform',
    },
    eventTypes: [],
  };

  function tr(key, fallback) {
    if (typeof window.t === 'function') {
      const val = window.t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  }

  function getAuthHeaders() {
    const headers = {};
    try {
      const tok = localStorage.getItem('auth_token');
      if (tok) headers['Authorization'] = `Bearer ${tok}`;
    } catch (_) {}
    return headers;
  }

  function getMapCtx() {
    if (typeof window.__dideGetMap === 'function') {
      return window.__dideGetMap();
    }
    return { map: null, markersLayer: null };
  }

  function buildQueryParams(extra = {}) {
    const params = new URLSearchParams();
    const merged = { ...state.filters, ...extra };
    if (merged.event_type_id) params.set('event_type_id', merged.event_type_id);
    if (merged.start_date) params.set('start_date', merged.start_date);
    if (merged.end_date) params.set('end_date', merged.end_date);
    if (merged.weight) params.set('weight', merged.weight);
    return params.toString();
  }

  /* ===================== HEATMAP LAYER ===================== */

  async function fetchHeatmapData() {
    const qs = buildQueryParams({ weight: state.weightMode });
    const res = await fetch(`/api/analytics/heatmap${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.heatPoints = Array.isArray(data.points) ? data.points : [];
    state.heatTimestamps = Array.isArray(data.timestamps) ? data.timestamps : [];
    return data;
  }

  function getVisibleHeatPoints() {
    if (state.timeFraction >= 0.999 || state.heatPoints.length === 0) {
      return state.heatPoints;
    }
    const cutoffCount = Math.max(1, Math.round(state.heatPoints.length * state.timeFraction));
    return state.heatPoints.slice(0, cutoffCount);
  }

  function updateTimeSliderLabel() {
    const lbl = document.getElementById('hm-time-label');
    if (!lbl) return;
    if (state.heatPoints.length === 0) {
      lbl.textContent = '0 pts';
      return;
    }
    const pts = getVisibleHeatPoints();
    const lastIdx = Math.min(pts.length - 1, state.heatTimestamps.length - 1);
    const ts = state.heatTimestamps[lastIdx];
    const dateStr = ts ? new Date(ts).toISOString().slice(0, 10) : '';
    lbl.textContent = dateStr ? `${pts.length}/${state.heatPoints.length} (${dateStr})` : `${pts.length}/${state.heatPoints.length}`;
  }

  function renderHeatLayer() {
    const { map, markersLayer } = getMapCtx();
    if (!map || typeof L === 'undefined' || typeof L.heatLayer !== 'function') return;

    if (state.heatLayer) {
      try { map.removeLayer(state.heatLayer); } catch (_) {}
      state.heatLayer = null;
    }

    if (!state.heatmapActive) {
      if (markersLayer && state.hideMarkers && !map.hasLayer(markersLayer)) {
        map.addLayer(markersLayer);
      }
      return;
    }

    const pts = getVisibleHeatPoints();
    state.heatLayer = L.heatLayer(pts, {
      radius: state.radius,
      blur: state.blur,
      maxZoom: 17,
      max: 1.0,
      minOpacity: Math.min(0.45, state.maxOpacity * 0.5),
      gradient: {
        0.2: '#3b82f6',
        0.45: '#22c55e',
        0.7: '#facc15',
        0.88: '#f97316',
        1.0: '#ef4444',
      },
    }).addTo(map);

    if (markersLayer) {
      if (state.hideMarkers && map.hasLayer(markersLayer)) {
        map.removeLayer(markersLayer);
      } else if (!state.hideMarkers && !map.hasLayer(markersLayer)) {
        map.addLayer(markersLayer);
      }
    }

    updateTimeSliderLabel();
  }

  async function setHeatmapActive(active) {
    state.heatmapActive = active;
    const btn = document.getElementById('btn-heatmap-toggle');
    const panel = document.getElementById('hm-control-panel');
    if (btn) btn.classList.toggle('active', active);
    if (panel) panel.classList.toggle('hidden', !active);

    stopPlayback();

    if (active) {
      try {
        await fetchHeatmapData();
        renderHeatLayer();
        // Smoothly fit map to heatmap points if user is zoomed far out
        const { map } = getMapCtx();
        if (map && state.heatPoints.length > 0 && map.getZoom() < 12) {
          const latlngs = state.heatPoints.map((p) => [p[0], p[1]]);
          map.fitBounds(L.latLngBounds(latlngs), { padding: [50, 50], maxZoom: 15 });
        }
      } catch (err) {
        console.error('[Heatmap] load error:', err);
      }
    } else {
      renderHeatLayer();
    }
  }

  function stopPlayback() {
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    const playBtn = document.getElementById('hm-play-btn');
    if (playBtn) playBtn.textContent = '▶ ' + tr('analyticsPlay', 'Play');
  }

  function togglePlayback() {
    if (state.playTimer) {
      stopPlayback();
      return;
    }
    const slider = document.getElementById('hm-time-slider');
    const playBtn = document.getElementById('hm-play-btn');
    if (state.timeFraction >= 0.99) state.timeFraction = 0.05;
    if (playBtn) playBtn.textContent = '⏸ ' + tr('analyticsPause', 'Pause');
    state.playTimer = setInterval(() => {
      state.timeFraction = Math.min(1, state.timeFraction + 0.05);
      if (slider) slider.value = String(Math.round(state.timeFraction * 100));
      renderHeatLayer();
      if (state.timeFraction >= 1) {
        stopPlayback();
      }
    }, 350);
  }

  /* ===================== ANALYTICS DASHBOARD ===================== */

  async function loadEventTypes() {
    try {
      const res = await fetch('/api/public/event_types', { credentials: 'include' });
      if (!res.ok) return;
      const list = await res.json();
      if (Array.isArray(list)) state.eventTypes = list;
    } catch (_) {}

    const sel = document.getElementById('an-filter-type');
    if (!sel) return;
    const currentVal = sel.value;
    sel.innerHTML = `<option value="">${tr('analyticsAllTypes', 'All Event Types')}</option>`;
    for (const et of state.eventTypes) {
      const id = et.event_type_id ?? et.id;
      const lang = (window.getLanguage ? window.getLanguage() : 'tr').toLowerCase();
      const label =
        lang === 'en' && et.event_type_name_translations
          ? et.event_type_name_translations
          : et.event_type_name || `#${id}`;
      const opt = document.createElement('option');
      opt.value = String(id);
      opt.textContent = label;
      sel.appendChild(opt);
    }
    if (currentVal) sel.value = currentVal;
  }

  function isDarkTheme() {
    return document.documentElement.classList.contains('theme-dark');
  }

  function renderCharts(data) {
    if (typeof Chart === 'undefined') return;

    const textColor = isDarkTheme() ? '#e5e7eb' : '#1f2937';
    const gridColor = isDarkTheme() ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.08)';
    const palette = [
      '#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
      '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1',
    ];

    // 1. Category Chart
    const catCanvas = document.getElementById('an-chart-category');
    if (catCanvas) {
      if (state.charts.category) state.charts.category.destroy();
      const lang = (window.getLanguage ? window.getLanguage() : 'tr').toLowerCase();
      const cats = data.by_category || [];
      const labels = cats.map((c) => (lang === 'en' && c.name_en ? c.name_en : c.name));
      const counts = cats.map((c) => c.count);

      state.charts.category = new Chart(catCanvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels,
          datasets: [
            {
              data: counts,
              backgroundColor: labels.map((_, i) => palette[i % palette.length]),
              borderWidth: 1,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'right',
              labels: { color: textColor, boxWidth: 12, font: { size: 11 } },
            },
          },
        },
      });
    }

    // 2. Timeline Chart
    const timeCanvas = document.getElementById('an-chart-timeline');
    if (timeCanvas) {
      if (state.charts.timeline) state.charts.timeline.destroy();
      const timeline = data.timeline || [];
      state.charts.timeline = new Chart(timeCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: timeline.map((t) => t.day),
          datasets: [
            {
              label: tr('analyticsEventsPerDay', 'Events / Day'),
              data: timeline.map((t) => t.count),
              borderColor: '#2563eb',
              backgroundColor: 'rgba(37, 99, 235, 0.16)',
              fill: true,
              tension: 0.3,
              pointRadius: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { ticks: { color: textColor, maxTicksLimit: 8 }, grid: { color: gridColor } },
            y: { beginAtZero: true, ticks: { color: textColor, precision: 0 }, grid: { color: gridColor } },
          },
          plugins: {
            legend: { labels: { color: textColor } },
          },
        },
      });
    }
  }

  function renderHotspots(hotspots) {
    const container = document.getElementById('an-hotspots-list');
    if (!container) return;
    if (!hotspots || hotspots.length === 0) {
      container.innerHTML = `<div class="analytics-empty">${tr('analyticsNoData', 'No events match the selected filters.')}</div>`;
      return;
    }

    container.innerHTML = '';
    hotspots.forEach((h, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hotspot-item';
      btn.innerHTML = `
        <div>
          <div style="font-weight:700;font-size:0.86rem;">#${idx + 1} ${tr('analyticsHotspot', 'Hotspot')}</div>
          <div class="hotspot-coords">${Number(h.lat).toFixed(4)}, ${Number(h.lng).toFixed(4)}</div>
        </div>
        <span class="hotspot-badge">${h.count} ${tr('analyticsEventsShort', 'ev')}</span>
      `;
      btn.addEventListener('click', () => {
        closeDashboard();
        const { map } = getMapCtx();
        if (map) {
          map.flyTo([Number(h.lat), Number(h.lng)], 16, { duration: 1.0 });
        }
        if (!state.heatmapActive) {
          setHeatmapActive(true);
        }
      });
      container.appendChild(btn);
    });
  }

  async function refreshDashboard() {
    const qs = buildQueryParams();
    try {
      const res = await fetch(`/api/analytics/summary${qs ? `?${qs}` : ''}`, {
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const k = data.kpis || {};
      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(val);
      };
      setText('an-kpi-total', k.total_events ?? 0);
      setText('an-kpi-30d', k.last_30_days ?? 0);
      setText('an-kpi-7d-sub', `${tr('analyticsLast7Days', 'Last 7 days')}: ${k.last_7_days ?? 0}`);
      setText('an-kpi-agrees', k.total_agrees ?? 0);
      setText('an-kpi-media', `${k.media_coverage_pct ?? 0}%`);
      setText('an-kpi-types-sub', `${tr('analyticsDistinctTypes', 'Active types')}: ${k.distinct_types ?? 0}`);

      renderCharts(data);
      renderHotspots(data.hotspots);
    } catch (err) {
      console.error('[Analytics] summary error:', err);
    }
  }

  function openDashboard() {
    const modal = document.getElementById('analytics-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    loadEventTypes();
    refreshDashboard();
  }

  function closeDashboard() {
    const modal = document.getElementById('analytics-modal');
    if (modal) modal.classList.add('hidden');
  }

  /* ===================== DOM INJECTION & EVENTS ===================== */

  function injectUI() {
    // 1. Heatmap Floating Panel (fixed overlay on body so map-wrap overflow never clips it)
    if (!document.getElementById('hm-control-panel')) {
      const panel = document.createElement('div');
      panel.id = 'hm-control-panel';
      panel.className = 'hm-control-panel hidden';
      panel.innerHTML = `
        <div class="hm-panel-head">
          <span class="hm-panel-title">🔥 <span data-i18n="analyticsHeatmapTitle">${tr('analyticsHeatmapTitle', 'Density Heatmap')}</span></span>
          <button type="button" id="hm-close-btn" class="hm-close-btn" aria-label="Close">✕</button>
        </div>
        <div class="hm-row">
          <label><span data-i18n="analyticsRadius">${tr('analyticsRadius', 'Radius')}</span><span id="hm-radius-val">${state.radius}px</span></label>
          <input type="range" id="hm-radius" min="10" max="60" value="${state.radius}" />
        </div>
        <div class="hm-row">
          <label><span data-i18n="analyticsBlur">${tr('analyticsBlur', 'Blur')}</span><span id="hm-blur-val">${state.blur}px</span></label>
          <input type="range" id="hm-blur" min="5" max="40" value="${state.blur}" />
        </div>
        <div class="hm-row">
          <label><span data-i18n="analyticsWeightMode">${tr('analyticsWeightMode', 'Weight Mode')}</span></label>
          <select id="hm-weight-mode">
            <option value="uniform" data-i18n="analyticsWeightCount">${tr('analyticsWeightCount', 'Event Density (Count)')}</option>
            <option value="agrees" data-i18n="analyticsWeightAgrees">${tr('analyticsWeightAgrees', 'Agreement Weighted')}</option>
          </select>
        </div>
        <div class="hm-row">
          <label><span data-i18n="analyticsTimePlayback">${tr('analyticsTimePlayback', 'Timeline Playback')}</span></label>
          <input type="range" id="hm-time-slider" min="5" max="100" value="100" />
          <div class="hm-time-controls">
            <button type="button" id="hm-play-btn" class="hm-play-btn">▶ <span data-i18n="analyticsPlay">${tr('analyticsPlay', 'Play')}</span></button>
            <span id="hm-time-label" class="hm-time-label">100%</span>
          </div>
        </div>
        <label class="hm-checkbox-row">
          <input type="checkbox" id="hm-hide-markers" />
          <span data-i18n="analyticsHideMarkers">${tr('analyticsHideMarkers', 'Hide point markers')}</span>
        </label>
        <div class="hm-gradient-bar"></div>
        <div class="hm-gradient-labels">
          <span data-i18n="analyticsLow">${tr('analyticsLow', 'Low')}</span>
          <span data-i18n="analyticsMedium">${tr('analyticsMedium', 'Medium')}</span>
          <span data-i18n="analyticsHigh">${tr('analyticsHigh', 'High')}</span>
        </div>
      `;
      document.body.appendChild(panel);
    }

    // 2. Analytics Dashboard Modal
    if (!document.getElementById('analytics-modal')) {
      const modal = document.createElement('div');
      modal.id = 'analytics-modal';
      modal.className = 'analytics-modal-backdrop hidden';
      modal.innerHTML = `
        <div class="analytics-modal-card" role="dialog" aria-modal="true" aria-labelledby="an-modal-title">
          <div class="analytics-modal-header">
            <h2 id="an-modal-title">📊 <span data-i18n="analyticsDashboardTitle">${tr('analyticsDashboardTitle', 'Spatial Analytics Dashboard')}</span></h2>
            <button type="button" id="an-modal-close" class="hm-close-btn" aria-label="Close" style="font-size:1.3rem;">✕</button>
          </div>
          <div class="analytics-modal-body">
            <div class="analytics-filters">
              <div class="analytics-filter-group">
                <label for="an-filter-type">${tr('analyticsEventType', 'Event Type')}</label>
                <select id="an-filter-type"><option value="">${tr('analyticsAllTypes', 'All Event Types')}</option></select>
              </div>
              <div class="analytics-filter-group">
                <label for="an-filter-start">${tr('analyticsStartDate', 'Start Date')}</label>
                <input type="date" id="an-filter-start" />
              </div>
              <div class="analytics-filter-group">
                <label for="an-filter-end">${tr('analyticsEndDate', 'End Date')}</label>
                <input type="date" id="an-filter-end" />
              </div>
              <div class="analytics-filter-actions">
                <button type="button" id="an-apply-btn" class="an-btn primary">${tr('analyticsApply', 'Apply')}</button>
                <button type="button" id="an-reset-btn" class="an-btn">${tr('analyticsReset', 'Reset')}</button>
                <button type="button" id="an-export-csv" class="an-btn success">⬇ CSV</button>
              </div>
            </div>

            <div class="analytics-kpi-grid">
              <div class="analytics-kpi-card">
                <div class="analytics-kpi-label">${tr('analyticsTotalEvents', 'Total Events')}</div>
                <div class="analytics-kpi-value" id="an-kpi-total">–</div>
                <div class="analytics-kpi-sub" id="an-kpi-types-sub"></div>
              </div>
              <div class="analytics-kpi-card">
                <div class="analytics-kpi-label">${tr('analyticsLast30Days', 'Last 30 Days')}</div>
                <div class="analytics-kpi-value" id="an-kpi-30d">–</div>
                <div class="analytics-kpi-sub" id="an-kpi-7d-sub"></div>
              </div>
              <div class="analytics-kpi-card">
                <div class="analytics-kpi-label">${tr('analyticsTotalAgrees', 'Total Agreements')}</div>
                <div class="analytics-kpi-value" id="an-kpi-agrees">–</div>
                <div class="analytics-kpi-sub">${tr('analyticsCommunityConfirm', 'Community validations')}</div>
              </div>
              <div class="analytics-kpi-card">
                <div class="analytics-kpi-label">${tr('analyticsMediaCoverage', 'Media Coverage')}</div>
                <div class="analytics-kpi-value" id="an-kpi-media">–</div>
                <div class="analytics-kpi-sub">${tr('analyticsWithPhotoVideo', 'Events with photo/video')}</div>
              </div>
            </div>

            <div class="analytics-charts-grid">
              <div class="analytics-chart-card">
                <h3>${tr('analyticsTrendTitle', 'Temporal Event Trend')}</h3>
                <div class="analytics-chart-wrap"><canvas id="an-chart-timeline"></canvas></div>
              </div>
              <div class="analytics-chart-card">
                <h3>${tr('analyticsCategoryTitle', 'Events by Category')}</h3>
                <div class="analytics-chart-wrap"><canvas id="an-chart-category"></canvas></div>
              </div>
            </div>

            <div class="analytics-chart-card">
              <h3>📍 ${tr('analyticsHotspotsTitle', 'Top Spatial Hotspots (PostGIS Grid Clusters — Click to Zoom)')}</h3>
              <div id="an-hotspots-list" class="analytics-hotspots-list"></div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    bindEvents();
  }

  function bindEvents() {
    const hmBtn = document.getElementById('btn-heatmap-toggle');
    if (hmBtn) {
      hmBtn.addEventListener('click', () => setHeatmapActive(!state.heatmapActive));
    }

    const dashBtn = document.getElementById('btn-analytics-dashboard');
    if (dashBtn) {
      dashBtn.addEventListener('click', openDashboard);
    }

    const hmClose = document.getElementById('hm-close-btn');
    if (hmClose) hmClose.addEventListener('click', () => setHeatmapActive(false));

    const radiusEl = document.getElementById('hm-radius');
    if (radiusEl) {
      radiusEl.addEventListener('input', (e) => {
        state.radius = Number(e.target.value);
        const v = document.getElementById('hm-radius-val');
        if (v) v.textContent = `${state.radius}px`;
        renderHeatLayer();
      });
    }

    const blurEl = document.getElementById('hm-blur');
    if (blurEl) {
      blurEl.addEventListener('input', (e) => {
        state.blur = Number(e.target.value);
        const v = document.getElementById('hm-blur-val');
        if (v) v.textContent = `${state.blur}px`;
        renderHeatLayer();
      });
    }

    const weightEl = document.getElementById('hm-weight-mode');
    if (weightEl) {
      weightEl.addEventListener('change', async (e) => {
        state.weightMode = e.target.value;
        await fetchHeatmapData();
        renderHeatLayer();
      });
    }

    const hideMarkersEl = document.getElementById('hm-hide-markers');
    if (hideMarkersEl) {
      hideMarkersEl.addEventListener('change', (e) => {
        state.hideMarkers = e.target.checked;
        renderHeatLayer();
      });
    }

    const timeSlider = document.getElementById('hm-time-slider');
    if (timeSlider) {
      timeSlider.addEventListener('input', (e) => {
        stopPlayback();
        state.timeFraction = Number(e.target.value) / 100;
        renderHeatLayer();
      });
    }

    const playBtn = document.getElementById('hm-play-btn');
    if (playBtn) playBtn.addEventListener('click', togglePlayback);

    const modalClose = document.getElementById('an-modal-close');
    if (modalClose) modalClose.addEventListener('click', closeDashboard);

    const modal = document.getElementById('analytics-modal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeDashboard();
      });
    }

    const applyBtn = document.getElementById('an-apply-btn');
    if (applyBtn) {
      applyBtn.addEventListener('click', async () => {
        state.filters.event_type_id = document.getElementById('an-filter-type')?.value || '';
        state.filters.start_date = document.getElementById('an-filter-start')?.value || '';
        state.filters.end_date = document.getElementById('an-filter-end')?.value || '';
        await refreshDashboard();
        if (state.heatmapActive) {
          await fetchHeatmapData();
          renderHeatLayer();
        }
      });
    }

    const resetBtn = document.getElementById('an-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        state.filters.event_type_id = '';
        state.filters.start_date = '';
        state.filters.end_date = '';
        const tEl = document.getElementById('an-filter-type');
        const sEl = document.getElementById('an-filter-start');
        const eEl = document.getElementById('an-filter-end');
        if (tEl) tEl.value = '';
        if (sEl) sEl.value = '';
        if (eEl) eEl.value = '';
        await refreshDashboard();
        if (state.heatmapActive) {
          await fetchHeatmapData();
          renderHeatLayer();
        }
      });
    }

    const exportBtn = document.getElementById('an-export-csv');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const qs = buildQueryParams();
        window.location.href = `/api/analytics/export.csv${qs ? `?${qs}` : ''}`;
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDashboard();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectUI);
  } else {
    injectUI();
  }

  // Expose minimal API for debugging/testing
  window.DiDEAnalytics = {
    openDashboard,
    closeDashboard,
    setHeatmapActive,
    refreshDashboard,
  };
})();
