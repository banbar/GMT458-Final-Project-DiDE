const fs = require('node:fs');
const path = require('node:path');
const secret = () => require('node:crypto').randomBytes(32).toString('hex');
const dest = path.join(__dirname, '.env');
if (!fs.existsSync(dest)) {
  const lines = ['CASE_STUDY=Hacettepe', 'DIDE_DB_ADMIN='+secret(), 'DIDE_APP_PASSWORD='+secret(),
    'DIDE_JWT='+secret(), 'DIDE_EMAIL_KEY=A1'+secret(), 'DIDE_DEMO_PASSWORD=Demo!8'+secret().slice(0,18)];
  fs.writeFileSync(dest, lines.join('\n')+'\n',{flag:'wx',mode:0o600});
  console.log('Created docker/.env for the isolated demo. Keep it private.');
} else console.log('Reusing docker/.env unchanged.');
