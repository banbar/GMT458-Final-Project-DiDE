const test = require('node:test');
const assert = require('node:assert/strict');
const { ENVIRONMENTAL_SEVERITIES, normalizeEnvironmentalSeverity } = require('../environmental-severity');

test('supports the three severity levels', () => {
  assert.deepEqual(ENVIRONMENTAL_SEVERITIES, ['low', 'medium', 'high']);
  for (const level of ENVIRONMENTAL_SEVERITIES) {
    assert.equal(normalizeEnvironmentalSeverity(level), level);
  }
});
test('normalizes whitespace and case', () => {
  assert.equal(normalizeEnvironmentalSeverity(' HIGH '), 'high');
});
test('defaults missing values to medium', () => {
  assert.equal(normalizeEnvironmentalSeverity(undefined), 'medium');
  assert.equal(normalizeEnvironmentalSeverity(null), 'medium');
});
test('rejects unsupported values', () => {
  for (const value of ['', 'critical', 42, ['high'], {}, true]) {
    assert.equal(normalizeEnvironmentalSeverity(value), null);
  }
});
