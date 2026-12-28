/* Detection quality on synthetic data with known true locations.
     node evaluation/detection.js        -> prints the tables and writes evaluation/results/detection.md
   The rule under test is the one used by the application (duplicate_detection.js).

   Data: OBJECTS real objects of one event type are placed at random in a square; every object is reported
   1-4 times. The reported accuracy a is drawn from a log-normal distribution (median 8 m). 10% of the reports are
   picked on the map (no accuracy, error sigma 4 m). For a circular normal error the 95% radius is 2.4477 sigma
   and the 68% radius is 1.5096 sigma. Both meanings of coords.accuracy are tested: 95% (W3C Geolocation 2016,
   assumed by the rule) and 68% (current W3C draft).
   All numbers come from one seeded generator, so every run gives the same result. */
const fs = require('node:fs');
const path = require('node:path');
const { classifyPair, DEFAULTS } = require('../duplicate_detection');

const SEED = 458, REPEATS = 20, OBJECTS = 300;
const SPACINGS = [100, 50, 25, 10];                     // mean area per object = spacing^2 (metres)
const RADIUS_IN_SIGMA = { '95%': 2.4477, '68%': 1.5096 };

function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeReports(rand, spacing, radiusInSigma) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const side = Math.sqrt(OBJECTS) * spacing, reports = [];
  for (let obj = 0; obj < OBJECTS; obj++) {
    const x = rand() * side, y = rand() * side, n = 1 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const manual = rand() < 0.1;
      const a = manual ? null : Math.max(3, 8 * Math.exp(0.7 * normal()));
      const sigma = manual ? 4 : a / radiusInSigma;
      reports.push({ obj, a, x: x + sigma * normal(), y: y + sigma * normal() });
    }
  }
  return reports;
}

const METHODS = {
  'Proposed rule': (d, r, q) => classifyPair(d, r.a, q.a, DEFAULTS).status,
  'Fixed 10 m': (d) => (d <= 10 ? 'suspect' : 'none'),
  'Fixed 100 m': (d) => (d <= 100 ? 'suspect' : 'none')
};

function evaluate(reports) {
  const res = Object.fromEntries(Object.keys(METHODS).map(k => [k, { tp: 0, fp: 0, fn: 0, uncertain: 0 }]));
  for (let i = 0; i < reports.length; i++) for (let j = i + 1; j < reports.length; j++) {
    const r = reports[i], q = reports[j], same = r.obj === q.obj;
    const d = Math.hypot(r.x - q.x, r.y - q.y);
    for (const [name, f] of Object.entries(METHODS)) {
      const status = f(d, r, q), c = res[name];
      if (status === 'uncertain') c.uncertain++;
      if (status === 'suspect') { if (same) c.tp++; else c.fp++; }
      else if (same) c.fn++;                            // "uncertain" pairs of the same object count as missed
    }
  }
  return res;
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v) => Math.sqrt(v.reduce((a, b) => a + (b - mean(v)) ** 2, 0) / (v.length - 1));
const cell = (v) => `${mean(v).toFixed(3)} ± ${sd(v).toFixed(3)}`;

const rand = mulberry32(SEED);
const lines = [`Seed ${SEED}, ${REPEATS} repetitions, ${OBJECTS} objects per repetition, mean ± standard deviation.`];
for (const [level, radiusInSigma] of Object.entries(RADIUS_IN_SIGMA)) {
  lines.push('', `### Reported accuracy is a ${level} radius`, '',
    '| Object spacing | Method | Precision | Recall | F1 | Uncertain pairs |', '|---|---|---|---|---|---|');
  for (const spacing of SPACINGS) {
    const acc = Object.fromEntries(Object.keys(METHODS).map(k => [k, { p: [], r: [], f: [], u: [] }]));
    for (let k = 0; k < REPEATS; k++) {
      for (const [name, c] of Object.entries(evaluate(makeReports(rand, spacing, radiusInSigma)))) {
        const p = c.tp / (c.tp + c.fp || 1), r = c.tp / (c.tp + c.fn);
        acc[name].p.push(p); acc[name].r.push(r); acc[name].f.push(2 * p * r / (p + r || 1)); acc[name].u.push(c.uncertain);
      }
    }
    for (const [name, m] of Object.entries(acc)) {
      lines.push(`| ${spacing} m | ${name} | ${cell(m.p)} | ${cell(m.r)} | ${cell(m.f)} | ${mean(m.u).toFixed(1)} |`);
    }
  }
}
const out = lines.join('\n') + '\n';
fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'results', 'detection.md'), out);
console.log(out);
