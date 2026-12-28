// Unit tests of the decision rule and of the weighted mean (no database needed)
const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyPair, searchRadiusM, combineMeasurements } = require('../duplicate_detection');

test('suspect when d <= sqrt(a1^2 + a2^2)', () => {
  assert.deepEqual(classifyPair(5, 3, 4), { status: 'suspect', thresholdM: 5 });
  assert.equal(classifyPair(5.01, 3, 4).status, 'none');
});

test('unknown accuracy uses the fixed 10 m threshold', () => {
  for (const [a1, a2] of [[null, null], [null, 4], [30, undefined], [0, 5]]) {
    assert.equal(classifyPair(10, a1, a2).status, 'suspect');
    assert.equal(classifyPair(10.1, a1, a2).status, 'none');
  }
});

test('accuracy worse than 50 m gives no decision', () => {
  assert.equal(classifyPair(1, 51, 5).status, 'uncertain');
  assert.equal(classifyPair(1, 5, 80).status, 'uncertain');
  assert.equal(classifyPair(20, null, 80).status, 'uncertain');
  assert.equal(classifyPair(500, 51, 5).status, 'none');
  assert.equal(classifyPair(1, 50, 50).status, 'suspect');
});

test('both limits are configurable', () => {
  const opts = { fallbackM: 25, maxAccuracyM: 100 };
  assert.equal(classifyPair(20, null, null, opts).status, 'suspect');
  assert.equal(classifyPair(90, 80, 60, opts).status, 'suspect');
});

test('search radius covers every distance that can be a suspect', () => {
  assert.ok(searchRadiusM(null) >= Math.hypot(50, 50));
  assert.ok(searchRadiusM(200) >= Math.hypot(200, 50));
});

test('weighted mean uses w = 1/a^2 and accuracy 1/sqrt(sum w)', () => {
  const c = combineMeasurements([
    { lat: 10, lng: 20, accuracy: 3, source: 'gps' },
    { lat: 11, lng: 21, accuracy: 6, source: 'gps' }
  ]);
  assert.ok(Math.abs(c.lat - 10.2) < 1e-12 && Math.abs(c.lng - 20.2) < 1e-12);
  assert.ok(Math.abs(c.accuracy - 1 / Math.sqrt(1 / 9 + 1 / 36)) < 1e-12);
  assert.ok(c.accuracy < 3);
});

test('manual and unknown measurements do not move the location', () => {
  assert.equal(combineMeasurements([{ lat: 1, lng: 1, accuracy: null, source: 'manual' }]), null);
  const c = combineMeasurements([
    { lat: 1, lng: 1, accuracy: null, source: 'manual' },
    { lat: 2, lng: 2, accuracy: null, source: 'gps' },
    { lat: 3, lng: 3, accuracy: 5, source: 'gps' }
  ]);
  assert.deepEqual([c.lat, c.lng, c.n], [3, 3, 1]);
});
