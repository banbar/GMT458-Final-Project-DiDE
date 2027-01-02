'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { configureRender, provisionDemo } = require('../deployment');

test('leaves non-Render installs alone and fails when hosted settings are missing', () => {
  const env = {};
  configureRender(env);
  assert.deepEqual(env, {});
  assert.throws(() => configureRender({RENDER:'true'}), /DATABASE_URL/);
});

test('uses the service URL for CORS and respects configured map settings', () => {
  const env = {RENDER:'true', RENDER_EXTERNAL_URL:'https://example.org/',
    DATABASE_URL:'test', EMAIL_ENCRYPTION_KEY:'test', JWT_SECRET:'test', MAP_INITIAL_ZOOM:'17'};
  configureRender(env);
  assert.equal(env.RESTRICT_GNSS, 'false');
  assert.equal(env.CORS_ORIGIN,'https://example.org');
  assert.equal(env.MAP_INITIAL_ZOOM,'17');
});

test('demo provisioning is opt-in and refuses short passwords before connecting', async () => {
  await provisionDemo(null, '');
  await assert.rejects(provisionDemo(null, 'short'), /length/);
});

test('initial installation checks for existing DiDE tables before running SQL', async () => {
  const { installEmptyDatabase } = require('../deployment');
  const calls = [];
  const pool = { connect: async () => ({
    query: async sql => { calls.push(sql); return {rows:[{n:5}]}; },
    release() {}
  }) };
  await installEmptyDatabase(pool);
  assert.ok(calls.some(s => s.includes('pg_tables')));
  assert.ok(!calls.some(s => s.includes('CREATE TABLE')));
  assert.equal(calls.at(-1),'COMMIT');
});
