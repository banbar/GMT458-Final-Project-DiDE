const test = require('node:test');
const assert = require('node:assert/strict');
const { createGmail } = require('./gmail');
const env = {GMAIL_CLIENT_ID:'id', GMAIL_CLIENT_SECRET:'secret', GMAIL_REFRESH_TOKEN:'refresh', GMAIL_FROM_EMAIL:'sender@example.org'};
const mail = {to:'user@example.org', subject:'E-posta Doğrulama', html:'<b>verify</b>'};
test('verification and reset share one access token and send separate messages', async () => {
  let tokens = 0;
  const messages = [];
  const client = createGmail(env, async (url, opts) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      tokens++;
      assert.equal(opts.body.get('grant_type'), 'refresh_token');
      return Response.json({access_token:'test', expires_in:3600});
    }
    assert.equal(url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    assert.equal(opts.headers.Authorization, 'Bearer test');
    const raw = Buffer.from(JSON.parse(opts.body).raw,'base64url').toString();
    assert.match(raw, /From: DiDe <sender@example.org>/);
    assert.match(raw, /To: user@example.org/);
    messages.push(raw);
    return Response.json({id:'1'});
  });
  await client.sendMail(mail);
  await client.sendMail({...mail, subject:'Reset',html:'123456'});
  assert.equal(tokens,1);
  assert.match(messages[0], /verify/);
  assert.match(messages[1], /123456/);
});
test('reject missing config and multiple recipients', async () => {
  assert.throws(()=>createGmail({}), /Missing/);
  await assert.rejects(createGmail(env, assert.fail).sendMail({...mail,to:'a@b.co,c@d.co'}), /Invalid/);
});
test('401 refreshes once, failure remains visible', async () => {
  let calls = 0;
  const client = createGmail(env, async () => ++calls % 2 ? Response.json({access_token:'x',expires_in:3600}) : new Response(null,{status:401}));
  await assert.rejects(client.sendMail(mail), /Gmail HTTP 401/);
  assert.equal(calls,4);
});
test('OAuth failure does not send', async () => {
  const client = createGmail(env, async () => new Response(null,{status:400}));
  await assert.rejects(client.sendMail(mail), /OAuth HTTP 400/);
});
