'use strict';
// Only for a fresh Render preview database, never the user's local database.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {Client} = require('pg');
const env = process.env;

async function setup() {
  if (!env.DATABASE_URL || !env.RENDER_EXTERNAL_URL || !env.DIDE_MAIL_SEED || !env.JWT_SECRET)
    throw Error('Incomplete preview settings');
  env.CORS_ORIGIN = new URL(env.RENDER_EXTERNAL_URL).origin;
  env.EMAIL_ENCRYPTION_KEY = createHash('sha256').update(env.DIDE_MAIL_SEED).digest('hex');
  env.PORT ||= '10000';
  env.DIDE_PUBLIC_PREVIEW = 'true';
  const db = new Client({connectionString:env.DATABASE_URL, connectionTimeoutMillis:10000});
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(4582200)');
    const {rows:[state]} = await db.query("SELECT to_regclass('public.event') AS events, to_regclass('public.dide_preview') AS preview");
    if (state.events && !state.preview) throw Error('Expected a fresh preview database');
    if (!state.preview) {
      await db.query(fs.readFileSync(path.join(__dirname,'1_database_tables.sql'),'utf8'));
      await db.query('ALTER TABLE public.event ADD COLUMN IF NOT EXISTS weather jsonb');
      await db.query('CREATE TABLE public.dide_preview (sample integer PRIMARY KEY, event_id integer REFERENCES public.event)');
      const {rows:[type]} = await db.query("INSERT INTO public.event_type (event_type_name,event_type_name_translations,public_) VALUES ('Su birikintisi','Water accumulation',true) RETURNING event_type_id");
      // Fictional observations for checking the 100 m and local-day filters.
      const points = [[39.867,32.734,'2025-05-10T10:15:00.000Z'],[39.8674,32.7345,'2025-05-12T09:30:00.000Z']];
      for (const [i,[lat,lon,time]] of points.entries()) {
        const {rows:[event]} = await db.query(`INSERT INTO public.event
          (event_type,latitude,longitude,geom,created_at,description,created_by_name)
          VALUES ($1,$2,$3,ST_SetSRID(ST_MakePoint($3,$2),4326),$4,$5,'DiDE Demo') RETURNING event_id`,
          [type.event_type_id,lat,lon,time,'Beytepe · Demo '+(i+1)+' · Örnek bildirim / Sample report']);
        await db.query('INSERT INTO public.dide_preview VALUES ($1,$2)',[i+1,event.event_id]);
      }
    }
    await db.query('COMMIT');
    const snapshot = require('../weather').createWeatherService();
    const {rows} = await db.query(`SELECT e.event_id,latitude,longitude,created_at FROM public.event e
      JOIN public.dide_preview USING(event_id) WHERE weather->>'rain24' IS NULL`);
    for(const e of rows) {
      const weather = await snapshot(e.latitude,e.longitude,e.created_at.toISOString());
      if (weather.status==='ok') {
        await db.query(`UPDATE public.event SET weather=CASE WHEN weather->>'status'='ok'
          THEN weather || jsonb_build_object('rain24',$3::numeric) ELSE $1::jsonb END
          WHERE event_id=$2 AND weather->>'rain24' IS NULL`,[weather,e.event_id,weather.rain24]);
      } else await db.query('UPDATE public.event SET weather=$1 WHERE event_id=$2 AND weather IS NULL',[weather,e.event_id]);
      console.log('Preview weather',e.event_id,weather.status);
    }
  } finally { await db.end(); }
}
module.exports = setup;
if (require.main === module) setup().then(()=>require('../index.js')).catch(e=>{
  console.error('Preview startup failed',e.code || e.name);
  process.exitCode=1;
});
