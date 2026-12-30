'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ECOSYSTEM_BADGES,
  getMultiplierForCount,
  computePositiveBonus,
  getCharacterStages,
} = require('../src/greenscale');

test('Inverse-density multiplier rewards sparse areas (3x) over dense red zones (1x)', () => {
  assert.equal(getMultiplierForCount(0).multiplier, 3);
  assert.equal(getMultiplierForCount(5).multiplier, 3);
  assert.equal(getMultiplierForCount(6).multiplier, 2);
  assert.equal(getMultiplierForCount(17).multiplier, 2);
  assert.equal(getMultiplierForCount(18).multiplier, 1);
  assert.equal(getMultiplierForCount(40).zone, 'red');
});

test('4-stage character progression strictly enforces min. 5 badges per stage', () => {
  const s4 = getCharacterStages(4);
  assert.equal(s4[0].unlocked, true);   // Dünyaya Geliş
  assert.equal(s4[1].unlocked, false);  // Doğaya İlk Adım requires 5

  const s5 = getCharacterStages(5);
  assert.equal(s5[1].unlocked, true);
  assert.equal(s5[2].unlocked, false);  // Doğanın Parçası Olma requires 10

  const s15 = getCharacterStages(15);
  assert.equal(s15[3].unlocked, true);  // Doğayı Oluşturma requires 15
});

test('Positive observations ("İyi İzler") award +50 bonus points per 5 items', () => {
  assert.equal(computePositiveBonus(4).bonusPoints, 0);
  assert.equal(computePositiveBonus(5).bonusPoints, 50);
  assert.equal(computePositiveBonus(12).bonusPoints, 100);
  assert.equal(computePositiveBonus(12).nextSetProgress, 2);
});

test('All 5 everyday ecosystem badges include concrete street-level examples', () => {
  assert.equal(ECOSYSTEM_BADGES.length, 5);
  for (const b of ECOSYSTEM_BADGES) {
    assert.ok(Array.isArray(b.examples) && b.examples.length >= 3);
  }
});
