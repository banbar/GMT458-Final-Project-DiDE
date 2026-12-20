const test = require('node:test');
const assert = require('node:assert/strict');
const summarize = require('../public/analytics');
const register = require('../analytics');

test('Ankara reference counts include cluster zero and exclude noise', () => {
  const points = [4,3,5,5,9,7,46].flatMap((n,i)=>Array(n).fill({cluster:i===6?null:i}));
  const {clusters,clustered,noise} = summarize(points);
  assert.deepEqual([points.length,clusters,clustered,noise],[79,6,33,46]);
});
test('empty and all-noise sets', () => {
  assert.equal(summarize([]).clusters,0);
  assert.equal(summarize([{cluster:null}]).clustered,0);
});
test('admin middleware and bound parameters', async () => {
  const guard = [()=>{}], calls = [];
  let handler;
  register({get(path,auth,fn){
    assert.equal(path,'/api/admin/analytics');
    assert.equal(auth,guard);
    handler=fn;
  }},guard,{async query(sql,args){calls.push(args);return {rows:[]};}});
  const res = {set(){},status(code){this.code=code;return this;},json(){}};
  for(const query of [{eps:'-1'},{min:'0'},{type:'1 OR TRUE'},{from:'2026-02-30'},{from:'2026-12-14',to:'2026-12-13'}]){
    res.code=200;
    await handler({query},res);
    assert.equal(res.code,400);
  }
  assert.equal(calls.length,0);
  await handler({query:{}},res);
  assert.deepEqual(calls[0],[2000,3,null,null,null,true,null]);
});

const {periodCounts,clusterHull,eventExport}=require('../public/analytics-utils');
test('calendar counts fill empty days and start weeks on Monday',()=>{
  const rows=[{day:'2026-12-20'},{day:'2026-12-22'}];
  assert.deepEqual(periodCounts(rows,'day'),[['2026-12-20',1],['2026-12-21',0],['2026-12-22',1]]);
  assert.deepEqual(periodCounts(rows,'week'),[['2026-12-14',1],['2026-12-21',1]]);
  assert.deepEqual(periodCounts(rows,'month'),[['2026-12-01',2]]);
});
test('convex envelope skips interior points, duplicates and lines',()=>{
  assert.equal(clusterHull([[1,1],[1,1],[0,0],[0,2],[2,0],[2,2]]).length,4);
  assert.equal(clusterHull([[0,0],[2,2],[3,3]]).length,2);
});
test('export preserves cluster zero and XY order, escapes spreadsheet labels',()=>{
  const rows=[{id:3,lat:39.9,lon:32.8,cluster:0,label:'=test,"a"'}];
  const [feature]=JSON.parse(eventExport(rows,'geojson')).features;
  assert.deepEqual(feature.geometry.coordinates,[32.8,39.9]);
  assert.equal(feature.properties.cluster,0);
  assert.ok(eventExport(rows,'csv').includes(`"'=test,""a"""`));
});
test('polygon and state checks precede point selection',async()=>{
  let handle,body,km2=5;
  const calls=[];
  register({get(path,guard,fn){handle=fn;}},[],{async query(sql,args){
    calls.push(args);
    return {rows:sql.includes('ST_IsValid')?[{km2}]:[]};
  }});
  const res={set(){},status(n){this.code=n;return this;},json(v){body=v;}};
  for(const query of [{state:'x'},{area:'[]'},{area:'[[32,40],[33,40],[32,95]]'}]){
    await handle({query},res);
    assert.equal(res.code,400);
  }
  assert.equal(calls.length,0);
  const area='[[32,40],[33,40],[32,39]]';
  await handle({query:{area,state:'all'}},res);
  assert.equal(body.km2,5);
  assert.equal(calls[1][5],null);
  assert.deepEqual(JSON.parse(calls[1][6]).coordinates[0].at(-1),[32,40]);
  await handle({query:{state:'inactive'}},res);
  assert.equal(calls[3][5],false);
  km2=null;
  await handle({query:{area}},res);
  assert.equal(body.error,'invalid_area');
});

const {periodLabel,clipHeatArea}=require('../public/analytics-utils');
test('weekly and monthly labels use local month names',()=>{
  assert.match(periodLabel('2026-11-09','week','tr-TR'),/^9 Kas/);
  assert.match(periodLabel('2026-12-01','month','tr-TR'),/Ara.*2026/);
  assert.match(periodLabel('2026-11-09','week','en-GB'),/9 Nov/);
});
test('heat clip uses Leaflet coordinate order and closes the path',()=>{
  const calls=[];
  const ctx=new Proxy({},{get:(_,key)=>(...args)=>calls.push([key,...args])});
  const project=([lat,lng])=>({x:lng*2,y:lat*3});
  clipHeatArea(ctx,[],project);
  assert.equal(calls.length,0);
  clipHeatArea(ctx,[[32,39],[33,39],[33,40]],project);
  assert.deepEqual(calls,[['beginPath'],['moveTo',64,117],['lineTo',66,117],['lineTo',66,120],['closePath'],['clip']]);
});
