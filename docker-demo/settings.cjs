// Generate local demo credentials on the first run. Both services mount this
// volume read-only. The database and a restarted app must keep the same keys.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');

const folder = '/run/dide-demo';
const current = path.join(folder, 'current');

if (!fs.existsSync(current)) {
  const staging = fs.mkdtempSync(path.join(folder, '.init-'));
  try {
    const password = randomBytes(32).toString('hex');
    const jwt = randomBytes(32).toString('hex');
    let email;
    do {
      email = randomBytes(32).toString('hex');
    } while (!/[a-f]/.test(email) || !/[0-9]/.test(email) || new Set(email).size < 10);

    fs.writeFileSync(path.join(staging, 'db-password'), password + '\n', { mode: 0o444 });
    fs.writeFileSync(path.join(staging, 'web.env'),
      `PGPASSWORD=${password}\nJWT_SECRET=${jwt}\nEMAIL_ENCRYPTION_KEY=${email}\n`,
      { mode: 0o444 });
    fs.chmodSync(staging, 0o755);
    try {
      fs.renameSync(staging, current);
    } catch (error) {
      if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST') throw error;
    }
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

for (const name of ['db-password', 'web.env']) {
  fs.accessSync(path.join(current, name), fs.constants.R_OK);
}
