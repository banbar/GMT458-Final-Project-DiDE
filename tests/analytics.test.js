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
  assert.deepEqual(calls[0],[2000,3,null,null,null]);
});
