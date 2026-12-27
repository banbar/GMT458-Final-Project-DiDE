'use strict';

// Inject the clock and HTTP client so tests never send real coordinates.
function createWeatherService(request = fetch, clock = Date.now) {
  return async function snapshot(latitude, longitude, occurredAt) {
    const now = clock();
    const time = occurredAt == null ? new Date(now) : new Date(occurredAt);
    if (occurredAt != null && (typeof occurredAt !== 'string' ||
        !Number.isFinite(+time) || time.toISOString() !== occurredAt ||
        +time > now || time.getUTCFullYear() < 1940)) {
      throw new RangeError('invalid_event_time');
    }
    if (![latitude, longitude].every(Number.isFinite) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw new RangeError('invalid_position');
    }
    const eventTime = time.toISOString();
    time.setUTCMinutes(0, 0, 0);
    const hour = time.toISOString().slice(0, 16);
    const day = hour.slice(0, 10);
    const archive = now - time > 7 * 86400000;
    const url = new URL(archive ? 'https://archive-api.open-meteo.com/v1/archive'
                                : 'https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: latitude.toFixed(2), longitude: longitude.toFixed(2),
      start_date: new Date(+time - 23 * 3600000).toISOString().slice(0,10), end_date: day, timezone: 'GMT',
      hourly: 'temperature_2m,precipitation,wind_speed_10m',
      temperature_unit: 'celsius', precipitation_unit: 'mm', wind_speed_unit: 'kmh'
    });
    const base = { eventTime, hour: time.toISOString(), source: 'Open-Meteo',
      product: archive ? 'archive' : 'forecast' };
    try {
      const response = await request(url, { signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error('provider');
      const { hourly } = await response.json();
      const i = hourly.time.indexOf(hour);
      const temperature = hourly.temperature_2m[i];
      const rain = hourly.precipitation[i];
      const wind = hourly.wind_speed_10m[i];
      if (i < 0 || ![temperature, rain, wind].every(Number.isFinite) ||
          rain < 0 || wind < 0) throw new Error('missing_data');
      // Each timestamp marks the end of the preceding one-hour interval.
      const samples = hourly.precipitation.slice(Math.max(0,i-23),i+1);
      const complete = samples.length === 24 && samples.every((n,k) =>
        Number.isFinite(n) && n>=0 && hourly.time[i-23+k] ===
          new Date(+time-(23-k)*3600000).toISOString().slice(0,16));
      const rain24 = complete ? Number(samples.reduce((a,b)=>a+b,0).toFixed(3)) : null;
      return { ...base, status: 'ok', rain24, temperature, precipitation: rain, wind };
    } catch {
      return { ...base, status: 'unavailable' };
    }
  };
}

module.exports = { createWeatherService };
