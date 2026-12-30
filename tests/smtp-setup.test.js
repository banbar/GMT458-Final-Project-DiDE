'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyGmail } = require('../auth-mail/verify-smtp');

test('SMTP setup: verifies TLS/auth without sending a message', async () => {
  let checked = false, closed = false;
  await verifyGmail({ user: 'sender@gmail.com', password: 'abcdefghijklmnop' }, config => {
    assert.equal(config.host, 'smtp.gmail.com'); assert.equal(config.port, 587);
    assert.equal(config.requireTLS, true); assert.equal(config.secure, false);
    assert.equal(config.debug, false); assert.equal(config.logger, false);
    assert.equal(config.auth.user, 'sender@gmail.com');
    return { async verify() { checked = true; }, close() { closed = true; } };
  });
  assert.ok(checked && closed);
});

test('SMTP setup: closes on failure and rejects invalid setup input', async () => {
  let closed = false;
  await assert.rejects(verifyGmail({ user: 'sender@gmail.com', password: 'abcdefghijklmnop' }, () => ({
    async verify() { throw Object.assign(new Error('test error'), { code: 'EAUTH' }); }, close() { closed = true; }
  })), { code: 'EAUTH' });
  assert.ok(closed);
  for (const settings of [null, {}, { user: 'student@hacettepe.edu.tr', password: 'abcdefghijklmnop' },
    { user: 'sender@gmail.com', password: 'ordinary-password' }]) await assert.rejects(verifyGmail(settings), { code: 'INPUT' });
});
