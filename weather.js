const TTL = 30 * 60 * 1000;
const cache = new Map();
const pending = new Map();
const fields = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m';
async function query(points) {
  const key = JSON.stringify(points);
  const old = cache.get(key);
  if (old && Date.now() - old.time < TTL) return old.data;
  if (pending.has(key)) return pending.get(key);
  if (pending.size >= 12) throw new Error('busy');
  const task = (async () => {
    const rows = [];
    for (let i = 0; i < points.length; i += 40) {
      const batch = points.slice(i, i + 40);
      const params = new URLSearchParams({latitude: batch.map(p => p[0]).join(','), longitude: batch.map(p => p[1]).join(','), current: fields, timezone: 'Europe/Istanbul'});
      const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {signal: AbortSignal.timeout(20000)});
      if (!response.ok) throw new Error('weather upstream HTTP ' + response.status);
      const body = await response.json();
      const values = Array.isArray(body) ? body : [body];
      if (values.length !== batch.length || values.some(v => !v.current)) throw new Error('invalid weather response');
      values.forEach((v,j) => rows.push({lat:batch[j][0],lon:batch[j][1],...v.current}));
    }
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    cache.set(key,{time:Date.now(),data:rows});
    return rows;
  })();
  pending.set(key,task);
  try { return await task; } finally { pending.delete(key); }
}
module.exports = function(app) {
  app.post('/api/ankara-weather', async (req,res) => {
    const points = req.body?.points;
    if (!Array.isArray(points) || !points.length || points.length > 400 || points.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180)) return res.status(400).json({error:'invalid coordinates'});
    try { res.json(await query(points.map(p => p.map(v => Math.round(v*100)/100)))); }
    catch (e) {
      console.warn('[WEATHER] Open-Meteo request failed:', e?.cause?.code || e?.name || 'Error', e?.message || '');
      res.status(503).json({error:'weather unavailable'});
    }
  });
};
