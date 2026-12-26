// Run via docker compose exec -T app node - on the fresh CI fixture only.
const assert = require('node:assert/strict');
const speakeasy = require('speakeasy');
const base = 'http://127.0.0.1:3000/api';
const url = base + '/admin/analytics?state=all&eps=2000&min=3';
async function check() {
  assert.equal((await fetch(url)).status,401);
  const totp = speakeasy.totp({secret:process.env.DEMO_BASE32,encoding:'base32'});
  const login = await fetch(base+'/auth/login',{
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({usernameOrEmail:'demo_admin',password:process.env.DEMO_PASSWORD,totp})
  });
  assert.equal(login.status,200);
  const {token,user} = await login.json();
  assert.ok(token && user.role==='supervisor');
  const response = await fetch(url,{headers:{Authorization:'Bearer '+token}});
  assert.equal(response.status,200);
  const {points} = await response.json();
  assert.equal(points.length,100);
  assert.equal(points.filter(p=>p.active).length,80);
  assert.ok(points.every(p=>Number.isInteger(p.cluster)));
  assert.equal(new Set(points.map(p=>p.cluster)).size,12);
  console.log('PASS · HTTP 401, supervisor login, 100 events and 12 clusters');
}
check().catch(error=>{console.error(error.message);process.exitCode=1;});
