'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { createAuthMail, canonicalOrigin } = require('../auth-mail/flow');

async function setup(t, options = {}) {
  const calls = [], mails = [], warnings = [], scheduled = [];
  let time = Date.now();
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes('SELECT id')) return { rows: options.pending === false ? [] : [{ id: 17 }] };
      return { rows: [], rowCount: 1 };
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  const flow = createAuthMail({ pool: { async connect() { calls.push({ sql: 'CONNECT' }); return client; } },
    mailer: options.disabled ? null : { async sendMail(mail) {
      mails.push(mail);
      if (options.fail) throw Object.assign(new Error('private address, credential and token must not be logged'), { code: 'EAUTH' });
    } }, from: 'DiDE <sender@example.com>', baseUrl: 'http://localhost:3001',
    emailMatchSql: () => '(email=$1 OR email=$2)', emailMatchParams: email => ['encrypted:' + email, email],
    detectLang: () => 'tr', now: () => time, logger: { warn: value => warnings.push(value) },
    schedule: fn => scheduled.push(fn), maxQueue: options.maxQueue || 32 });
  const app = express(); app.use(express.json());
  let writes = 0;
  app.post('/register', flow.requireDelivery, flow.reserve, (_req, res) => { writes++; res.json({ ok: true }); });
  app.post('/forgot', flow.requireDelivery, flow.reserve, (_req, res) => { writes++; res.json({ ok: true }); });
  app.post('/resend', flow.requireDelivery, flow.reserve, flow.resend);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function post(route, email) {
    const r = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Host: 'untrusted.example' },
      body: JSON.stringify({ email }) });
    return { status: r.status, body: await r.json(), retry: r.headers.get('retry-after') };
  }
  return { post, calls, mails, warnings, flow, writes: () => writes,
    async drain() { scheduled.splice(0).forEach(fn => fn()); await flow.flush(); },
    advance(ms) { time += ms; } };
}

test('mail: only a configured HTTPS origin or localhost HTTP origin is accepted', () => {
  assert.equal(canonicalOrigin('https://atlas.example.com'), 'https://atlas.example.com');
  assert.equal(canonicalOrigin('http://localhost:3001/'), 'http://localhost:3001');
  for (const bad of ['http://public.example', 'https://user:pass@atlas.example', 'https://atlas.example/path',
    'https://atlas.example/?redirect=evil', 'javascript:alert(1)', '']) assert.throws(() => canonicalOrigin(bad));
});

test('mail: missing SMTP blocks registration, reset and resend before any database write', async t => {
  const f = await setup(t, { disabled: true });
  for (const route of ['/register', '/forgot', '/resend']) {
    const r = await f.post(route, 'student@example.com');
    assert.equal(r.status, 503); assert.equal(r.body.error, 'mailNotConfigured');
  }
  assert.equal(f.writes(), 0); assert.equal(f.calls.length, 0); assert.equal(f.mails.length, 0);
});

test('mail: invalid email types and malformed addresses never reach the database', async t => {
  const f = await setup(t);
  for (const email of [null, {}, [], 'bad', 'a@b', 'a\n@example.com', 'x'.repeat(260) + '@example.com']) {
    const r = await f.post('/resend', email); assert.equal(r.status, 400);
  }
  assert.equal(f.calls.length, 0);
});

test('mail: identical public response precedes both account lookup and sending', async t => {
  const exists = await setup(t);
  const absent = await setup(t, { pending: false });
  const a = await exists.post('/resend', 'student@example.com');
  const b = await absent.post('/resend', 'student@example.com');
  assert.equal(a.status, 202); assert.deepEqual(a, b);
  assert.equal(exists.calls.length, 0); assert.equal(absent.calls.length, 0);
  assert.deepEqual(Object.keys(a.body).sort(), ['message', 'ok']);
  await exists.drain(); await absent.drain();
  assert.equal(exists.mails.length, 1); assert.equal(absent.mails.length, 0);
});

test('mail: pending account receives a random expiring link using the configured origin, not Host', async t => {
  const f = await setup(t);
  const r = await f.post('/resend', 'Student@Example.com');
  await f.drain();
  assert.equal(f.mails.length, 1);
  const mail = f.mails[0];
  assert.equal(mail.to, 'student@example.com');
  assert.ok(mail.text.includes('http://localhost:3001/api/auth/verify?token='));
  assert.ok(!mail.text.includes('untrusted.example'));
  const token = mail.text.match(/token=([a-f0-9]{40})/)[1];
  assert.ok(!JSON.stringify(r.body).includes(token));
  const update = f.calls.find(x => x.sql.startsWith('UPDATE'));
  assert.equal(update.params[0], token); assert.equal(update.params[2], 17);
  assert.ok(update.params[1] instanceof Date);
  assert.ok(f.calls.some(x => x.sql === 'COMMIT'));
  assert.ok(!f.calls.some(x => /email_verified\s*=\s*true|is_verified\s*=\s*true/i.test(x.sql)));
});

test('mail: unknown, verified, inactive and privileged users are excluded by the lookup', async t => {
  const f = await setup(t, { pending: false });
  await f.post('/resend', 'student@example.com'); await f.drain();
  const select = f.calls.find(x => x.sql.includes('SELECT id'));
  assert.match(select.sql, /role='user'/);
  assert.match(select.sql, /COALESCE\(is_active,true\)=true/);
  assert.match(select.sql, /COALESCE\(email_verified,false\)=false/);
  assert.match(select.sql, /FOR UPDATE/);
  assert.ok(!select.sql.includes('student@example.com'));
  assert.deepEqual(select.params, ['encrypted:student@example.com', 'student@example.com']);
  assert.equal(f.mails.length, 0); assert.ok(!f.calls.some(x => x.sql.startsWith('UPDATE')));
});

test('mail: SMTP failure rolls the verification-token update back without leaking private details', async t => {
  const f = await setup(t, { fail: true });
  await f.post('/resend', 'student@example.com'); await f.drain();
  assert.ok(f.calls.some(x => x.sql === 'ROLLBACK'));
  assert.ok(!f.calls.some(x => x.sql === 'COMMIT'));
  assert.deepEqual(f.warnings, ['[auth-mail] Verification delivery failed (EAUTH).']);
});

test('mail: per-address cooldown blocks repeated mail and expires after one minute', async t => {
  const f = await setup(t);
  assert.equal((await f.post('/resend', 'student@example.com')).status, 202);
  const denied = await f.post('/resend', 'STUDENT@example.com');
  assert.equal(denied.status, 429); assert.equal(denied.retry, '60');
  f.advance(60001);
  assert.equal((await f.post('/resend', 'student@example.com')).status, 202);
  await f.drain(); assert.equal(f.mails.length, 2);
  assert.notEqual(f.mails[0].text, f.mails[1].text);
});

test('mail: queue capacity is bounded', async t => {
  const f = await setup(t, { maxQueue: 2 });
  assert.equal((await f.post('/resend', 'one@example.com')).status, 202);
  assert.equal((await f.post('/resend', 'two@example.com')).status, 202);
  assert.equal((await f.post('/resend', 'three@example.com')).status, 503);
  await f.drain(); assert.equal(f.mails.length, 2);
});

test('mail: the live server wires guards and leaves ordinary login and verification enabled', () => {
  const code = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  assert.match(code, /app.post\('\/api\/auth\/register', authMail.requireDelivery, authMail.reserve/);
  assert.match(code, /app.post\('\/api\/auth\/forgot\/start', authMail.requireDelivery, authMail.reserve/);
  assert.match(code, /if \(!u.email_verified\) return res.status\(403\)/);
  assert.match(code, /const verifyLink = authMail.verificationLink\(verifyToken\)/);
  assert.match(code, /requireTLS: true/);
  assert.match(code, /crypto.randomInt\(100000, 1000000\)/);
});
