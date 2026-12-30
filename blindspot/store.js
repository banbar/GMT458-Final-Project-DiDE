'use strict';
const { cells } = require('./core');
class MemoryStore {
  constructor(observations = []) { this.observations = observations.slice(); this.counter = observations.length; }
  async features() { return cells(); }
  async list(topic, cell) { return this.observations.filter(o => o.topic === topic && (!cell || o.cell_id === cell)); }
  async add(record, userId) {
    const item = { ...record, id: ++this.counter, created_at: new Date().toISOString() };
    // Demo has no accounts; no identity is invented or persisted.
    this.observations.push(item); return item;
  }
}
class PgStore {
  constructor(pool) { this.pool = pool; }
  async features() {
    const { rows } = await this.pool.query('SELECT id, ST_AsGeoJSON(geom)::json AS geometry FROM blindspot_cells ORDER BY id');
    return rows.map(r => ({ type:'Feature', properties:{ id:r.id }, geometry:r.geometry }));
  }
  async list(topic, cell) {
    const { rows } = await this.pool.query(`SELECT id, cell_id, topic, outcome, note, observed_at, created_at,
      ST_X(geom) AS lng, ST_Y(geom) AS lat FROM blindspot_observations
      WHERE topic=$1 AND ($2::text IS NULL OR cell_id=$2) ORDER BY observed_at DESC, id DESC`, [topic,cell || null]);
    return rows;
  }
  async add(r, userId) {
    const { rows } = await this.pool.query(`INSERT INTO blindspot_observations
      (cell_id,topic,outcome,note,observed_at,created_by,geom)
      VALUES ($1,$2,$3,$4,$5,$6,ST_SetSRID(ST_MakePoint($7,$8),4326)) RETURNING id,created_at`,
    [r.cell_id,r.topic,r.outcome,r.note,r.observed_at,userId,r.lng,r.lat]);
    return { ...r, ...rows[0] };
  }
}
module.exports = { MemoryStore, PgStore };
