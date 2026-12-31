import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {read,series,compare,monthOf} from '../public/timeline/time.mjs';
import {server} from './server.mjs';
const text=readFileSync(new URL('../public/timeline/demo.geojson',import.meta.url),'utf8');
const demo=JSON.parse(text),{rows}=read(demo);
test('UTC month boundary',()=>assert.equal(monthOf('2026-03-01T01:00:00+03:00'),'2026-02'));
test('bad dates and missing offset',()=>{
 for(const d of ['2026-02-29','2026-03-01T01:00',''])assert.equal(monthOf(d),null);
 assert.equal(monthOf('2024-02-29'),'2024-02');
});
test('exclude invalid points',()=>{
 const f=demo.features[0];
 assert.equal(read({...demo,features:[f,null,{...f,geometry:{type:'Point',coordinates:[30,95]}}]}).skipped,2);
});
test('reject grids',()=>assert.throws(()=>read({...demo,metadata:{location_precision:'aggregation_cell'}}),/Grid/));
test('missing month',()=>assert.deepEqual(series([{month:'2026-01'},{month:'2026-03'}]).map(x=>x.items.length),[1,0,1]));
test('filters keep months',()=>assert.deepEqual(series(rows,'month','absent').map(x=>x.items.length),Array(24).fill(0)));
test('year totals',()=>assert.deepEqual(series(rows,'year').map(x=>x.items.length),[249,272]));
test('monthly change',()=>{
 const s=series(rows),c=compare(s.at(-1).items,s.at(-2).items);
 assert.deepEqual([c.current,c.previous,c.delta,c.changes[0].zone,c.changes[0].delta],[36,24,12,'Centre',10]);
});
test('move one December date to November',()=>{
 const s=series(read(JSON.parse(text.replace('2026-12-01T11:00:00.000Z','2026-11-01T11:00:00.000Z'))).rows);
 assert.deepEqual(s.slice(-2).map(x=>x.items.length),[25,35]);
});
test('HTTP demo and private paths',async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  assert.deepEqual(await (await fetch(url+'/sample-time')).json(),{current:36,previous:24,delta:12});
  assert.equal((await fetch(url+'/timeline/')).status,200);
  assert.equal((await fetch(url+'/.env')).status,404);
 }finally{server.close()}
});
test('Demo signup, sign-in, preferences and logout',async()=>{
 process.env.TIMELINE_DB=':memory:';
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 let cookie='';
 const call=(path,body,site=origin)=>fetch(origin+'/timeline/account/'+path,{method:body?'POST':'GET',headers:{origin:site,cookie,'content-type':'application/json','x-timeline':'1'},body:JSON.stringify(body)});
 const data={name:'student',password:crypto.randomUUID().slice(0,5)+'Ii7'};
 try{
  assert.equal((await call('signup',data,'https://example.org')).status,403);
  assert.equal((await call('prefs',{})).status,401);
  for(const value of ['Ii7'+'x'.repeat(4),'Ii7'+'x'.repeat(22),'a7'.repeat(9),'A7'.repeat(9),'Aa'.repeat(9),...['İ','ı','ş','Ж','!',' ','_','١'].map(c=>data.password+c)]){
   assert.equal((await call('signup',{...data,password:value})).status,400);
  }
  assert.equal((await call('signup',{name:'limit24',password:data.password.repeat(3)})).status,200);
  const registration=await call('signup',data);
  assert.equal(registration.status,200);
  cookie=registration.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('signup',{...data,name:data.name.toUpperCase()})).status,409);
  const prefs={tr:true,dark:true,osm:false};
  assert.equal((await call('prefs',prefs)).status,200);
  await call('logout',{});
  assert.equal((await (await call('me')).json()).name,null);
  assert.equal((await call('login',{...data,password:crypto.randomUUID()})).status,401);
  const login=await call('login',data);
  cookie=login.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await call('me')).json(),{name:data.name,prefs});
 }finally{server.close()}
});
