// Run explicitly in the local demo container after the web health check.
const {Client}=require('pg');
const bcrypt=require('bcrypt');
const {createWeatherService}=require('../weather');
async function demo(){
  const password=process.env.DIDE_DEMO_PASSWORD;
  if(!password || process.env.PGDATABASE!=='dide_ankara') throw Error('Local demo settings missing');
  const db=new Client();
  await db.connect();
  try {
    const username='weatherdemo';
    await db.query('BEGIN');
    try {
      if(!(await db.query('SELECT 1 FROM users WHERE username=$1',[username])).rowCount){
        const hash=await bcrypt.hash(password,10);
        await db.query("SELECT set_config('app.password_plain',$1,true)",[password]);
        await db.query(`INSERT INTO users(username,password_hash,role,email_verified,is_verified,is_active)
          VALUES ($1,$2,'user',true,true,true)`,[username,hash]);
      }
      await db.query('COMMIT');
    } catch(err){
      await db.query('ROLLBACK');
      throw err;
    }
    await db.query(`INSERT INTO event_type(event_type_name,event_type_name_translations,public_)
      SELECT 'Su birikintisi','Water accumulation',true WHERE NOT EXISTS
      (SELECT 1 FROM event_type WHERE event_type_name='Su birikintisi')`);
    const type=(await db.query("SELECT event_type_id FROM event_type WHERE event_type_name='Su birikintisi' AND active LIMIT 1")).rows[0];
    const url='http://127.0.0.1:'+process.env.PORT;
    async function request(route,body,token){
      const r=await fetch(url+route,{method:body?'POST':'GET',
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        body: JSON.stringify(body)});
      const j=await r.json();
      console.log(route,r.status);
      if(!r.ok) throw Error(route+' '+j.error);
      return j;
    }
    const {token,user}=await request('/api/auth/login',{usernameOrEmail:username,password});
    const description='Beytepe | Demo - Örnek su birikintisi bildirimi';
    const latitude=39.867,longitude=32.734,occurred_at='2025-05-10T10:15:00.000Z';
    const existing=(await db.query(`SELECT event_id,weather FROM event WHERE created_by_id=$1
      AND description=$2 AND latitude=$3 AND longitude=$4 AND active LIMIT 1`,
      [user.id,description,latitude,longitude])).rows[0];
    let id=existing?.event_id;
    if(!existing){
      const record=await request('/api/submit_olay',{event_type:type.event_type_id,description,
        latitude,longitude,occurred_at,include_weather:true},token);
      id=record.event_id;
    } else if(existing.weather?.status==='unavailable'){
      const w=await createWeatherService()(latitude,longitude,occurred_at);
      if(w.status==='ok')await db.query("UPDATE event SET weather=$1 WHERE event_id=$2 AND weather->>'status'='unavailable'",[w,id]);
    }
    const event=(await request('/api/events_all')).find(e=>e.event_id===id);
    if(!event?.weather)throw Error('Missing marker or weather field');
    console.log('Beytepe',event.weather);
  }finally{await db.end()}
}
demo().catch(e=>{console.error(e.message);process.exitCode=1});
