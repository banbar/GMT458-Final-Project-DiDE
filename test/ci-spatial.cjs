// Disposable Compose database only. Run in CI, never on the live service.
const assert = require('node:assert/strict');
const {Client} = require('pg');
async function main(){
  assert.equal(process.env.DIDE_TEST_DATABASE,'disposable');
  const db = new Client();
  await db.connect();
  try {
    const types=await db.query("INSERT INTO event_type(event_type_name,public_) VALUES ('CI Flood',true),('CI Private',false) RETURNING event_type_id");
    const [flood,other]=types.rows.map(t=>t.event_type_id);
    const add=async(m,delta,type=flood,active=true,weather=null)=>
      (await db.query(`INSERT INTO event(event_type,geom,created_at,active,weather)
       VALUES ($1, ST_Project(ST_SetSRID(ST_MakePoint(32.66,39.98),4326)::geography,$2::float8,0::float8)::geometry,
       '2026-12-27T09:56Z'::timestamptz+$3::interval,$4,$5) RETURNING event_id`,
       [type,m,delta,active,weather])).rows[0].event_id;
    const get=id=>fetch('http://127.0.0.1:'+process.env.PORT+'/api/event/'+id+'/recurrence');
    const id=await add(0,'0 days');
    assert.equal((await get('invalid')).status,400);
    assert.equal((await get(await add(5,'-1 hour',other))).status,404);
    await add(100.1,'-1 day');
    await add(30,'-90 days');
    await add(20,'-1 day',flood,false);
    await add(20,'1 minute');
    await add(99.9,'-1 hour');
    const first=await (await get(id)).json();
    assert.deepEqual(first.days,[{day:'2026-12-27',reports:2}]);
    await add(10,'-89 days');
    await add(30,'4 days',flood,true,{eventTime:'2026-12-26T20:59:00.000Z'});
    await add(20,'4 days',flood,true,{eventTime:'2026-12-26T21:00:00.000Z'});
    const final=await (await get(id)).json();
    assert.equal(final.reports,5);
    assert.equal(final.days.length,3);
    assert.equal(final.days[0].reports,3);
    console.log('PASS: public visibility, distance, status and local dates');
  } finally {await db.end();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});

