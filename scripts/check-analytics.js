// Run explicitly with node scripts/check-analytics.js against a configured local DiDE.
require('dotenv').config();
const {Client} = require('pg');
const assert = require('node:assert/strict');
const register = require('../analytics');
const summarize = require('../public/analytics');
const {eventExport} = require('../public/analytics-utils');
async function main(){
  const db = new Client(process.env.DATABASE_URL ? {connectionString:process.env.DATABASE_URL} : {});
  await db.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    let handler;
    register({get(path,guard,fn){handler=fn;}},[],db);
    async function analyze(query) {
      let value;
      const res = {set(){},status(code){this.code=code;return this;},json(data){value=data;}};
      await handler({query},res);
      assert.ok(value?.points,JSON.stringify(value));
      return value;
    }
    for(const state of ['active','inactive','all']){
      const {points}=await analyze({state});
      const reference=await db.query(`SELECT COUNT(*)::int AS n FROM public.event WHERE geom IS NOT NULL
        AND NOT ST_IsEmpty(geom) AND ($1::boolean IS NULL OR active=$1)`,[state==='all'?null:state==='active']);
      assert.equal(points.length,reference.rows[0].n);
      const {clusters,clustered,noise}=summarize(points);
      assert.equal(clustered+noise,points.length);
      assert.equal(JSON.parse(eventExport(points,'geojson')).features.length,points.length);
      console.log({state,points:points.length,clusters,clustered,noise});
    }
    const box=[[32.7,39.85],[32.9,39.85],[32.9,40],[32.7,40]];
    const result=await analyze({state:'all',area:JSON.stringify(box)});
    const check=await db.query('SELECT COUNT(*)::int AS n FROM public.event WHERE ST_Intersects(geom,ST_MakeEnvelope(32.7,39.85,32.9,40,4326))');
    assert.equal(result.points.length,check.rows[0].n);
    assert.ok(result.km2>0);
    console.log('PASS · Ankara polygon',result.points.length,'points',result.km2.toFixed(2),'km²');
  } finally {
    await db.query('ROLLBACK').finally(()=>db.end());
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
