'use strict';
// A deliberately small pilot: a geographic grid, not a legal campus boundary.
const AREA = Object.freeze({ west: 32.724, south: 39.858, dx: 0.003, dy: 0.00225, cols: 8, rows: 8 });
const TOPICS = Object.freeze({ litter: 'Çöp / atık', lighting: 'Aydınlatma', accessibility: 'Erişilebilirlik' });
const DAY = 86400000;
function cells() {
  return Array.from({ length: AREA.cols * AREA.rows }, (_, n) => {
    const x = n % AREA.cols, y = Math.floor(n / AREA.cols);
    const w = AREA.west + x * AREA.dx, s = AREA.south + y * AREA.dy;
    return { type: 'Feature', properties: { id: `B-${x}-${y}` }, geometry: { type: 'Polygon',
      coordinates: [[[w,s],[w+AREA.dx,s],[w+AREA.dx,s+AREA.dy],[w,s+AREA.dy],[w,s]]] } };
  });
}
function cellAt(lng, lat) {
  const x = Math.floor((lng - AREA.west) / AREA.dx + 1e-10);
  const y = Math.floor((lat - AREA.south) / AREA.dy + 1e-10);
  return x >= 0 && x < AREA.cols && y >= 0 && y < AREA.rows ? `B-${x}-${y}` : null;
}
function bad(message) { const e = new Error(message); e.status = 400; throw e; }
function topic(value) { if (!Object.hasOwn(TOPICS, value)) bad('Geçerli bir konu seçin.'); return value; }
function days(value) { const n = Number(value ?? 30); if (![7,30,90].includes(n)) bad('Süre 7, 30 veya 90 gün olmalı.'); return n; }
function validate(body, now = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('Geçersiz kayıt.');
  const { lng, lat, outcome, note, observed_at } = body;
  if (typeof lng !== 'number' || typeof lat !== 'number' || !Number.isFinite(lng) || !Number.isFinite(lat)) bad('Haritadan bir konum seçin.');
  const cell_id = cellAt(lng, lat);
  if (!cell_id) bad('Konum pilot alanın dışında.');
  topic(body.topic);
  if (!['not_seen','issue'].includes(outcome)) bad('Gözlem sonucunu seçin.');
  if (typeof note !== 'string' || note.trim().length < 5 || note.length > 1000) bad('Açıklama 5–1000 karakter olmalı.');
  if (typeof observed_at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(observed_at)) bad('Saat dilimi içeren bir gözlem tarihi gerekli.');
  const t = Date.parse(observed_at);
  if (!Number.isFinite(t) || t > now || t < now - 365 * DAY) bad('Gözlem tarihi son bir yıl içinde ve geçmişte olmalı.');
  if (body.scope_confirmed !== true) bad('Yalnızca seçtiğiniz konumu değerlendirdiğinizi onaylayın.');
  return { cell_id, lng, lat, topic: body.topic, outcome, note: note.trim(), observed_at: new Date(t).toISOString() };
}
function summarize(features, observations, selectedTopic, windowDays, now = Date.now()) {
  topic(selectedTopic); days(windowDays);
  const cutoff = now - windowDays * DAY;
  const grouped = new Map();
  for (const o of observations) {
    if (o.topic !== selectedTopic || Date.parse(o.observed_at) > now) continue;
    if (!grouped.has(o.cell_id)) grouped.set(o.cell_id, []);
    grouped.get(o.cell_id).push(o);
  }
  return { type:'FeatureCollection', generated_at: new Date(now).toISOString(), topic: selectedTopic, days: windowDays,
    features: features.map(f => {
      const history = grouped.get(f.properties.id) || [];
      const recent = history.filter(o => Date.parse(o.observed_at) >= cutoff);
      const issue = recent.filter(o => o.outcome === 'issue').length;
      const clear = recent.length - issue;
      // A negative observation never erases a positive report from another point.
      const status = issue ? (clear ? 'mixed' : 'issue') : clear ? 'not_seen' : history.length ? 'stale' : 'unknown';
      const latest = history.reduce((t,o) => Math.max(t,Date.parse(o.observed_at)),0);
      return { ...f, properties: { ...f.properties, status, recent_count: recent.length, total_count: history.length,
        issue_count: issue, not_seen_count: clear, last_observed: latest ? new Date(latest).toISOString() : null } };
    }) };
}
module.exports = { AREA, TOPICS, DAY, cells, cellAt, validate, topic, days, summarize };
