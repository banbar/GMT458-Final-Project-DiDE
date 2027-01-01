/* Speed of the nearby-records query (CANDIDATES_SQL) with and without a spatial index.
     node evaluation/index_benchmark.js  -> prints the table and writes evaluation/results/index.md
   Works only in its own database "dide_bench", which is dropped and created again.
   Connection: PGHOST, PGPORT, PGUSER, PGPASSWORD. */
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { CANDIDATES_SQL, searchRadiusM } = require('../duplicate_detection');

const DB = 'dide_bench', ROWS = 200000, POINTS = 30;
const CASES = [
  ['No spatial index', null],
  ['GIST on geom (geometry)', 'CREATE INDEX bench_gix ON event USING GIST (geom)'],
  ['GIST on (geom::geography)', 'CREATE INDEX bench_gix ON event USING GIST ((geom::geography))']
];
const quantile = (v, q) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(q * v.length))];

(async () => {
  const admin = new Client({ database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${DB}`);
  const db = new Client({ database: DB });
  await db.connect();
  try {
    await db.query(fs.readFileSync(path.join(__dirname, '../docs/initial_setup/1_database_tables.sql'), 'utf8'));
    await db.query('DROP INDEX IF EXISTS event_geog_gix');
    await db.query(`INSERT INTO event_type(event_type_name, public_, duplicate_check) VALUES ('bench', true, true)`);
    await db.query('SELECT setseed(0.458)');
    await db.query(`INSERT INTO event(event_type, geom, location_accuracy, location_source)
      SELECT 1, ST_SetSRID(ST_MakePoint(32.5 + random() * 0.5, 39.7 + random() * 0.4), 4326), 3 + random() * 40, 'gps'
        FROM generate_series(1, ${ROWS})`);
    await db.query('VACUUM ANALYZE event');
    const pts = (await db.query(`SELECT ST_X(geom) x, ST_Y(geom) y FROM event ORDER BY event_id LIMIT ${POINTS}`)).rows;
    const version = (await db.query('SELECT postgis_lib_version() v, current_setting($1) pg', ['server_version'])).rows[0];

    const lines = [`${ROWS} records, ${POINTS} different points, search radius ${searchRadiusM(null).toFixed(1)} m, ` +
      `PostgreSQL ${version.pg}, PostGIS ${version.v}. Times are "Execution Time" of EXPLAIN ANALYZE.`, '',
      '| Case | Plan | Median (ms) | 95th percentile (ms) |', '|---|---|---|---|'];
    const plans = [];
    for (const [name, ddl] of CASES) {
      await db.query('DROP INDEX IF EXISTS bench_gix');
      if (ddl) await db.query(ddl);
      await db.query('ANALYZE event');
      const times = [];
      let plan;
      for (const p of [pts[0], ...pts]) {               // the first run only warms the cache
        const r = await db.query('EXPLAIN (ANALYZE, FORMAT TEXT) ' + CANDIDATES_SQL, [1, p.x, p.y, searchRadiusM(null)]);
        plan = r.rows.map(x => x['QUERY PLAN']);
        times.push(parseFloat(plan.find(l => l.startsWith('Execution Time')).split(':')[1]));
      }
      times.shift();
      const scan = plan.find(l => / Scan /.test(l)).replace(/^[\s>-]+/, '').split('  (')[0];
      lines.push(`| ${name} | ${scan} | ${quantile(times, 0.5).toFixed(2)} | ${quantile(times, 0.95).toFixed(2)} |`);
      plans.push(`**${name}**`, '```', ...plan, '```', '');
    }
    const out = [...lines, '', '### EXPLAIN ANALYZE (last point)', '', ...plans].join('\n');
    fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'results', 'index.md'), out);
    console.log(out);
  } finally {
    await db.end();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.end();
  }
})().catch(e => { console.error(e); process.exit(1); });
