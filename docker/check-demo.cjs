// Runs inside db-demo's companion web container. Credentials enter via stdin.
const assert = require('node:assert/strict');
async function check() {
  const url = 'http://127.0.0.1:3000/api/';
  const password = require('node:fs').readFileSync(0,'utf8').trim();
  assert(password, 'Missing demo password');
  const login = await fetch(url+'auth/login', {method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({usernameOrEmail:'demo_supervisor',password})});
  assert.equal(login.status,200,'Demo login failed');
  const {token} = await login.json();
  assert(token,'Missing login token');
  const reply = await fetch(url+'admin/spatial-analysis?type=0&days=0&eps=25&min=5',
    {redirect:'error',headers:{Authorization:'Bearer '+token}});
  assert.equal(reply.status,200,'Analysis failed');
  const {n,points}=await reply.json();
  const counts=new Map();
  let noise=0;
  for(const {cid} of points) {
    if(cid===null) noise++;
    else counts.set(cid,(counts.get(cid)||0)+1);
  }
  console.log({points:n,clusters:counts.size,noise});
  assert.equal(n,81);
  assert.equal(points.length,81);
  assert.equal(noise,6);
  assert.deepEqual([...counts.values()],[25,25,25]);
  console.log('PASS | supervisor login and DBSCAN demo');
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
