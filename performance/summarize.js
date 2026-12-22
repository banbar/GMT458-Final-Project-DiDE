// Markdown table from JMeter CSV results: node performance/summarize.js results/*.csv
const fs = require('fs'), path = require('path');
console.log('| Run | Requests | Errors | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) | Requests/s |\n|---|---:|---:|---:|---:|---:|---:|---:|');
for (const file of process.argv.slice(2)) {
  const [head, ...lines] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const col = head.split(','), at = n => col.indexOf(n);
  const rows = lines.map(l => l.split(','));
  const ms = rows.map(r => +r[at('elapsed')]).sort((a, b) => a - b);
  const start = Math.min(...rows.map(r => +r[at('timeStamp')]));
  const end = Math.max(...rows.map(r => +r[at('timeStamp')] + +r[at('elapsed')]));
  const p = q => ms[Math.max(0, Math.ceil(q * ms.length) - 1)];
  const errors = rows.filter(r => r[at('success')] !== 'true').length;
  console.log(`| ${path.basename(file, '.csv')} | ${ms.length} | ${errors} | ${Math.round(ms.reduce((a, b) => a + b) / ms.length)} | ${p(.5)} | ${p(.95)} | ${ms.at(-1)} | ${(rows.length / ((end - start) / 1000)).toFixed(1)} |`);
}
