'use strict';
// The JMX plan uses a single label without commas and default JMeter CSV output.
const fs = require('node:fs');
const path = require('node:path');
const folder = process.argv[2] || __dirname;
for (const users of [1,5,10]) {
  const file = path.join(folder, 'events-' + users + '.jtl');
  const [header, ...lines] = fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  const fields = header.split(',');
  const rows = lines.map(line=>line.split(','));
  const col = key=>rows.map(row=>row[fields.indexOf(key)]);
  const times = col('elapsed').map(Number);
  const elapsed = [...times].sort((a,b)=>a-b);
  const n = elapsed.length;
  const errors = col('success').filter(v=>v!=='true').length;
  const starts = col('timeStamp').map(Number);
  const duration = Math.max(...starts.map((t,i)=>t+times[i])) - Math.min(...starts);
  console.log({users, peak:Math.max(...col('grpThreads').map(Number)), samples:n,
    meanMs:(elapsed.reduce((a,b)=>a+b,0)/n).toFixed(2), p95Ms:elapsed[Math.ceil(.95*n)-1],
    reqPerSec:(1000*n/duration).toFixed(2), errors});
  if (errors || n!==users*30) process.exitCode=1;
}
