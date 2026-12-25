const test = require('node:test');
const assert = require('node:assert/strict');
const { withinReportRadius, validPoint } = require('./public/report-location.js');

test('A report must be within the configured distance of its reported GPS fix', () => {
  const fix = { lat: 39.92, lng: 32.85 };
  const north = metres => fix.lat + metres * 180 / (6371000 * Math.PI);
  for (const radius of [10, 100, 250]) {
    assert.equal(withinReportRadius(fix, north(radius - 0.01), fix.lng, radius), true);
    assert.equal(withinReportRadius(fix, north(radius + 0.01), fix.lng, radius), false);
  }
  assert.equal(withinReportRadius(fix, fix.lat, fix.lng + 0.01, 100), false);
});

test('Missing, non-numeric or impossible points cannot pass the distance check', () => {
  for (const lat of [null, undefined, NaN, Infinity, '0', 91, -91]) {
    assert.equal(validPoint(lat, 0), false);
    assert.equal(withinReportRadius({ lat, lng: 0 }, 0, 0, 100), false);
  }
  assert.equal(validPoint(0, 181), false);
  assert.equal(withinReportRadius(null, 0, 0, 100), false);
});
