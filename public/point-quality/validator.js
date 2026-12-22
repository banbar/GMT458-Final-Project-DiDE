/* DiDE Point Quality: pure validation shared by browser and Node.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiDEPointQuality = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  function validatePoint(f) {
    if (!object(f) || f.type !== 'Feature') return 'NOT_FEATURE';
    if (!object(f.geometry) || f.geometry.type !== 'Point') return 'NOT_POINT';
    const c = f.geometry.coordinates;
    if (!Array.isArray(c) || ![2, 3].includes(c.length) || !c.every(Number.isFinite)) return 'INVALID_POSITION';
    if (c[0] < -180 || c[0] > 180) return 'LONGITUDE_RANGE';
    if (c[1] < -90 || c[1] > 90) return 'LATITUDE_RANGE';
    if (!(f.properties === null || object(f.properties))) return 'INVALID_PROPERTIES';
    return null;
  }
  function inspect(collection) {
    if (!object(collection) || collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) throw new TypeError('Expected a GeoJSON FeatureCollection.');
    if (collection.features.length > 100000) throw new RangeError('Maximum 100,000 features per file.');
    const valid = [], issues = [], seen = new Map();
    let invalidCount = 0, duplicateCount = 0;
    collection.features.forEach((f, index) => {
      const code = validatePoint(f);
      if (code) { invalidCount++; issues.push({ row: index + 1, level: 'error', code }); return; }
      const key = f.geometry.coordinates.slice(0, 2).join(',');
      if (seen.has(key)) { duplicateCount++; issues.push({ row: index + 1, level: 'warning', code: 'SAME_LOCATION', firstRow: seen.get(key) }); }
      else seen.set(key, index + 1);
      valid.push(f);
    });
    return { total: collection.features.length, validCount: valid.length, invalidCount, duplicateCount, issues, cleaned: { type: 'FeatureCollection', features: valid } };
  }
  return { validatePoint, inspect };
});
