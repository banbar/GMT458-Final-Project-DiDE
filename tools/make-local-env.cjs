const fs=require('node:fs'), crypto=require('node:crypto');
const hex=()=>crypto.randomBytes(32).toString('hex');
const config={PORT:3000,PGPASSWORD:hex(),JWT_SECRET:hex(),EMAIL_ENCRYPTION_KEY:hex(),CORS_ORIGIN:'http://localhost:3000',CASE_STUDY:'PointQuality',OSRM_AUTOSTART:'false',EVENT_TYPE_VALIDITY_UNITS:'days;months;seconds',DEFAULT_LANG:'EN',MAP_INITIAL_LAT:39.87,MAP_INITIAL_LNG:32.73,MAP_INITIAL_ZOOM:14,PGPOOL_MAX:10,SITE_TITLE:'DiDE Point Quality',OPEN_DATA:'False',restrictGNSS:'False',LICENSE_CITIZEN:'citizen_license.txt',LICENSE_EXPERT:'expert_license.txt',LICENSE_SUPERVISOR:'expert_license.txt'};
fs.writeFileSync('.env',Object.entries(config).map(([k,v])=>`${k}=${v}`).join('\n')+'\n',{flag:'wx',mode:0o600});
console.log('Created .env; never commit it.');
