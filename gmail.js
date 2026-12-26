const nodemailer = require('nodemailer');

function createGmail(env, request = fetch) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_FROM_EMAIL } = env;
  if (![GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_FROM_EMAIL].every(Boolean))
    throw new Error('Missing Gmail API configuration');

  const composer = nodemailer.createTransport({
    streamTransport: true, buffer: true, newline: 'windows',
    disableFileAccess: true, disableUrlAccess: true
  });
  let cached, pending;
  async function refresh() {
    const response = await request('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({
        client_id: GMAIL_CLIENT_ID, client_secret: GMAIL_CLIENT_SECRET,
        refresh_token: GMAIL_REFRESH_TOKEN, grant_type: 'refresh_token'
      })
    });
    if (!response.ok) throw new Error('OAuth HTTP ' + response.status);
    const data = await response.json();
    if (!data.access_token) throw new Error('No Gmail access token');
    cached = { token: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
    return cached.token;
  }
  async function token() {
    if (cached && cached.until > Date.now()) return cached.token;
    pending ??= refresh().finally(() => { pending = null; });
    return pending;
  }
  return {
    async sendMail({ to, subject, html }) {
      if (typeof to !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to))
        throw new Error('Invalid recipient');
      const { message } = await composer.sendMail({
        from: { name: 'DiDe', address: GMAIL_FROM_EMAIL }, to: { address: to }, subject, html
      });
      const body = JSON.stringify({ raw: message.toString('base64url') });
      for (let attempt = 0; attempt < 2; attempt++) {
        const access = await token();
        const result = await request('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST', signal: AbortSignal.timeout(10000), body,
          headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }
        });
        if (result.ok) return;
        if (result.status !== 401 || attempt) throw new Error('Gmail HTTP ' + result.status);
        if (cached?.token === access) cached = null;
      }
    }
  };
}
module.exports = { createGmail };
