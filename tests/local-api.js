'use strict';
// Test only the local Compose services. The email never leaves the private Mailpit inbox.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const base = 'http://127.0.0.1:3000';
const mail = 'http://127.0.0.1:8025/api/v1';
const username = 'test' + crypto.randomBytes(5).toString('hex');
const email = username + '@example.invalid';
const password = crypto.randomBytes(14).toString('hex') + '!Aa7';
const post = (path, body, authorization = '', method = 'POST') => fetch(base + path, {
  headers: { 'Content-Type':'application/json', authorization, Origin:base },
  method, body:JSON.stringify(body)
});

async function main() {
  assert.equal((await post('/api/submit_olay', {})).status, 401);
  const signup = await post('/api/auth/register', { username, password, email });
  if (!signup.ok) throw new Error('Sign-up failed ' + signup.status + ' ' + (await signup.json()).error);
  const login = () => post('/api/auth/login', { usernameOrEmail: username, password });
  assert.equal((await login()).status, 403);
  const {messages} = await (await fetch(mail + '/messages')).json();
  const found = messages.find(m => m.To.some(t => t.Address === email));
  assert.ok(found, 'No email to the test address');
  const {HTML} = await (await fetch(mail + '/message/' + found.ID)).json();
  const verifyPath = HTML.match(/\/api\/auth\/verify\?token=[a-f0-9]+/)[0];
  assert.equal((await fetch(base + verifyPath)).status, 200);
  assert.equal((await fetch(base + verifyPath)).status, 400);
  const signedIn = await login();
  assert.equal(signedIn.status, 200);
  const {token} = await signedIn.json();
  assert.ok(token);
  const auth = 'Bearer ' + token;
  console.log('PASS registration, verification, single-use link, login and anonymous write protection');
  const types = await (await fetch(base + '/api/public/event_types')).json();
  const data = {event_type: types.find(t => t.event_type_name === 'Çevre gözlemi').event_type_id,
    latitude:39.869, longitude:32.734, description:'TEST • API kontrolü'};
  const save = fields => post('/api/submit_olay', {...data, ...fields}, auth);
  assert.equal((await save({environmental_severity:['high']})).status, 400);
  const created = await save({});
  assert.equal(created.status, 200);
  const {event_id} = await created.json();
  async function read() {
    const rows = await (await fetch(base + '/api/events_all')).json();
    return rows.find(e => e.event_id === event_id)?.environmental_severity;
  }
  assert.equal(await read(), 'medium');
  const change = level => post('/api/event/' + event_id, {environmental_severity:level}, auth, 'PATCH');
  assert.equal((await change('critical')).status, 400);
  for (const value of ['high', 'low']) {
    assert.equal((await change(value)).status, 200);
    assert.equal(await read(), value);
  }
  console.log('PASS create, default, invalid input, edit, public read, id', event_id);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
