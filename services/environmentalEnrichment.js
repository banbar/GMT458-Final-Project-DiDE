/**
 * Environmental Context Enrichment Service (Open-Meteo Integration)
 * Fetches real-time meteorological, air quality, and DEM elevation data
 * for submitted geospatial events with spatial-grid TTL caching.
 */

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const REQUEST_TIMEOUT_MS = 8000;     // 8 seconds timeout per external API
const MAX_CACHE_ENTRIES = 1000;

// In-memory spatial grid cache: key -> { data, expiresAt }
const spatialCache = new Map();

function getSpatialGridKey(lat, lng) {
  // ~1.1 km spatial resolution grid (2 decimal places)
  return `${Number(lat).toFixed(2)}:${Number(lng).toFixed(2)}`;
}

function getFromCache(key) {
  const entry = spatialCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    spatialCache.delete(key);
    return null;
  }
  return entry.data;
}

function saveToCache(key, data) {
  if (spatialCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = spatialCache.keys().next().value;
    spatialCache.delete(oldestKey);
  }
  spatialCache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

async function fetchJsonWithTimeout(url, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'DiDe-WebGIS/1.0' }
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retrieves meteorological, air quality, and elevation context for (lat, lng).
 * Never throws; returns null if all external services are unreachable.
 */
async function fetchEnvironmentalContext(lat, lng, options = {}) {
  const useCache = options.useCache !== false;
  const numLat = Number(lat);
  const numLng = Number(lng);

  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
    return null;
  }

  const gridKey = getSpatialGridKey(numLat, numLng);

  if (useCache) {
    const cached = getFromCache(gridKey);
    if (cached) {
      return {
        ...cached,
        cache_status: 'HIT',
        grid_key: gridKey
      };
    }
  }

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${numLat}&longitude=${numLng}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`;

  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${numLat}&longitude=${numLng}` +
    `&current=european_aqi,pm10,pm2_5`;

  const elevationUrl =
    `https://api.open-meteo.com/v1/elevation?latitude=${numLat}&longitude=${numLng}`;

  const [weatherRes, airRes, elevRes] = await Promise.allSettled([
    fetchJsonWithTimeout(weatherUrl),
    fetchJsonWithTimeout(airUrl),
    fetchJsonWithTimeout(elevationUrl)
  ]);

  if (weatherRes.status === 'rejected') {
    console.warn(`[env-context] weather fetch failed (${gridKey}):`, weatherRes.reason?.message || weatherRes.reason);
  }
  if (airRes.status === 'rejected') {
    console.warn(`[env-context] air quality fetch failed (${gridKey}):`, airRes.reason?.message || airRes.reason);
  }
  if (elevRes.status === 'rejected') {
    console.warn(`[env-context] elevation fetch failed (${gridKey}):`, elevRes.reason?.message || elevRes.reason);
  }

  const weatherCurrent =
    weatherRes.status === 'fulfilled' ? weatherRes.value?.current || null : null;
  const airCurrent =
    airRes.status === 'fulfilled' ? airRes.value?.current || null : null;
  const elevationVal =
    elevRes.status === 'fulfilled' && Array.isArray(elevRes.value?.elevation)
      ? elevRes.value.elevation[0]
      : null;

  // If all external APIs failed, fail gracefully without blocking event creation
  if (!weatherCurrent && !airCurrent && elevationVal == null) {
    return null;
  }

  const contextPayload = {
    fetched_at: new Date().toISOString(),
    provider: 'Open-Meteo APIs',
    elevation_m: elevationVal != null ? Number(elevationVal) : null,
    weather: weatherCurrent
      ? {
          temperature_c: weatherCurrent.temperature_2m ?? null,
          humidity_pct: weatherCurrent.relative_humidity_2m ?? null,
          wind_speed_kmh: weatherCurrent.wind_speed_10m ?? null,
          weather_code: weatherCurrent.weather_code ?? null
        }
      : null,
    air_quality: airCurrent
      ? {
          european_aqi: airCurrent.european_aqi ?? null,
          pm2_5: airCurrent.pm2_5 ?? null,
          pm10: airCurrent.pm10 ?? null
        }
      : null
  };

  if (useCache) {
    saveToCache(gridKey, contextPayload);
  }

  return {
    ...contextPayload,
    cache_status: 'MISS',
    grid_key: gridKey
  };
}

function getCacheStats() {
  return {
    entries: spatialCache.size,
    ttl_seconds: CACHE_TTL_MS / 1000,
    max_entries: MAX_CACHE_ENTRIES
  };
}

module.exports = {
  fetchEnvironmentalContext,
  getCacheStats
};
