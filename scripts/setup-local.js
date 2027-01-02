'use strict';
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const existing = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
const values = {};
for (const key of ['DIDE_DB_PASSWORD','DIDE_JWT_SECRET','EMAIL_ENCRYPTION_KEY','DIDE_DEMO_PASSWORD']) {
  if (!new RegExp('^' + key + '=', 'm').test(existing)) {
    values[key] = key === 'DIDE_DEMO_PASSWORD'
      ? randomBytes(14).toString('base64url') + '!Aa7'
      : randomBytes(32).toString('hex');
  }
}
if (Object.keys(values).length) {
  const lines = Object.entries(values).map(([key, value]) => key + '=' + value);
  fs.appendFileSync('.env', (existing ? '\n' : '') + lines.join('\n') + '\n', {mode: 0o600});
}
console.log('Local settings ready. Sign in as dide_demo using DIDE_DEMO_PASSWORD from your private .env.');
