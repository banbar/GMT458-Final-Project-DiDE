// Prints a sign-in token for JMeter: node performance/get-token.js [base url]   (needs DEMO_PASSWORD)
const base = process.argv[2] || 'http://localhost:3000';
fetch(`${base}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ usernameOrEmail: 'demo_supervisor', password: process.env.DEMO_PASSWORD })
}).then(r => r.json()).then(d => {
  if (!d.token) throw new Error(d.message || 'login failed');
  process.stdout.write(d.token);
}).catch(e => { console.error(e.message); process.exit(1); });
