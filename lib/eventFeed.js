'use strict';
/*
 * Event feed helpers for GET /api/events_all.
 *
 * The citizen map calls /api/events_all on every page load and every refresh. Before this
 * module the endpoint ran the full event query, serialised and gzipped every row, and also
 * ran an UPDATE (time-dependent expiry sweep) for EVERY request. Under load that made it the
 * slowest endpoint of DiDE (see Artillery-Analysis/outputs).
 *
 * What this module adds:
 *  1. A data version driven by PostgreSQL itself. Statement-level triggers on event,
 *     event_type and agrees send NOTIFY whenever rows really change; every Node process
 *     LISTENs and bumps its version. This catches every writer: the API, QField ingest, the
 *     expiry sweep, other workers and even manual edits in pgAdmin.
 *  2. Conditional GET: every feed response carries an ETag built from that version (plus the
 *     viewer, the bbox and a per-process build id). A browser that already has the current
 *     feed gets "304 Not Modified" without the event query running at all.
 *  3. A shared cache for anonymous (citizen) responses: the JSON body and its gzip are built
 *     once per data version and served to every visitor.
 *  4. A throttled, single-flight expiry sweep instead of one UPDATE per request.
 *  5. An optional bbox filter (?bbox=minLng,minLat,maxLng,maxLat) that uses the GIST index
 *     on event.geom, for clients that only need the visible part of the map.
 */

const crypto = require('crypto');
const zlib = require('zlib');

const BUILD_ID = crypto.randomBytes(4).toString('hex');

/* ---------------------------------------------------------------- bbox */

/**
 * Parses "minLng,minLat,maxLng,maxLat" (WGS84). Returns null when absent,
 * { error } when invalid, or { minLng, minLat, maxLng, maxLat } when valid.
 */
function parseBbox(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (Array.isArray(raw)) return { error: 'bbox must be given once' };
  const parts = String(raw).split(',').map((s) => s.trim());
  if (parts.length !== 4 || parts.some((p) => p === '')) {
    return { error: 'bbox must be minLng,minLat,maxLng,maxLat' };
  }
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return { error: 'bbox values must be numbers' };
  const [minLng, minLat, maxLng, maxLat] = nums;
  if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) {
    return { error: 'bbox is outside WGS84 bounds' };
  }
  if (minLng >= maxLng || minLat >= maxLat) {
    return { error: 'bbox min values must be smaller than max values' };
  }
  return { minLng, minLat, maxLng, maxLat };
}

function bboxKey(b) {
  return b ? [b.minLng, b.minLat, b.maxLng, b.maxLat].join(',') : 'all';
}

/* ---------------------------------------------------------------- ETag */

/**
 * Builds a weak ETag. The same data version, viewer and bbox always give the same tag;
 * any change in one of them gives a different tag.
 */
function makeEtag(version, viewerKey, bbox) {
  const h = crypto
    .createHash('sha1')
    .update(`${BUILD_ID}|${version}|${viewerKey}|${bboxKey(bbox)}`)
    .digest('base64url')
    .slice(0, 22);
  return `W/"f${version}-${h}"`;
}

/** RFC 9110 weak comparison of an If-None-Match header against one ETag. */
function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const header = String(ifNoneMatch).trim();
  if (header === '*') return true;
  const opaque = (t) => t.trim().replace(/^W\//, '');
  const want = opaque(etag);
  return header.split(',').some((t) => opaque(t) === want);
}

/* ---------------------------------------------------------------- cache */

/**
 * Small LRU cache for anonymous feed bodies. Entries are keyed by data version + bbox, so a
 * version bump makes old entries unreachable; they age out of the LRU.
 */
class FeedCache {
  constructor(maxEntries = 32) {
    this.max = maxEntries;
    this.map = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  get(key) {
    const v = this.map.get(key);
    if (!v) { this.misses += 1; return undefined; }
    this.map.delete(key);          // refresh LRU position
    this.map.set(key, v);
    this.hits += 1;
    return v;
  }

  set(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }

  clear() { this.map.clear(); }

  get size() { return this.map.size; }
}

/** Serialises a feed once and gzips it once, so cached hits only copy bytes. */
function buildEntry(rows, etag) {
  const json = Buffer.from(JSON.stringify(rows));
  return { etag, json, gzip: zlib.gzipSync(json, { level: 6 }), count: rows.length };
}

/* ---------------------------------------------------------------- single flight */

/**
 * Wraps an async function so that concurrent callers with the same key share one
 * in-flight promise (prevents a "thundering herd" of identical DB queries after the cache
 * is invalidated).
 */
function singleFlight() {
  const inflight = new Map();
  return function run(key, fn) {
    if (inflight.has(key)) return inflight.get(key);
    const p = Promise.resolve()
      .then(fn)
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
}

/* ---------------------------------------------------------------- expiry throttle */

/**
 * Returns a function that runs `task` at most once per `intervalMs`, and never twice at the
 * same time. Callers inside the interval get the last run's promise and do not wait for a
 * new UPDATE.
 */
function throttleAsync(task, intervalMs, now = () => Date.now()) {
  let last = -Infinity;
  let current = null;
  return function maybeRun() {
    if (current) return current;
    if (now() - last < intervalMs) return Promise.resolve(0);
    last = now();
    current = Promise.resolve()
      .then(task)
      .catch(() => 0)
      .finally(() => { current = null; });
    return current;
  };
}

/* ---------------------------------------------------------------- database */

const FEED_CHANNEL = 'dide_feed_changed';

/**
 * SQL that creates the change triggers. Idempotent; run at startup.
 *
 * Statement-level triggers with transition tables call pg_notify only when at least one row
 * was really inserted, updated or deleted (an UPDATE that matches no rows, such as an expiry
 * sweep with nothing to expire, does not invalidate anything).
 *
 * NOTIFY is transactional: PostgreSQL delivers it only after the writing transaction
 * commits, so a listener never sees a "changed" signal before the new rows are visible.
 * It takes no row lock, so concurrent writers cannot block or deadlock on it (an earlier
 * design that UPDATEd a one-row version table could deadlock two writers).
 */
const FEED_FUNCTION_SQL = `
CREATE OR REPLACE FUNCTION public.dide_feed_notify_new() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM new_rows) THEN
    PERFORM pg_notify('${FEED_CHANNEL}', TG_TABLE_NAME);
  END IF;
  RETURN NULL;
END $fn$;

CREATE OR REPLACE FUNCTION public.dide_feed_notify_old() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM old_rows) THEN
    PERFORM pg_notify('${FEED_CHANNEL}', TG_TABLE_NAME);
  END IF;
  RETURN NULL;
END $fn$;
`;

const FEED_TRIGGER_TABLES = ['event', 'event_type', 'agrees'];

function feedTriggerSql(table) {
  if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error('invalid table name');
  const t = `public.${table}`;
  const n = `dide_feed_${table}`;
  return `
DROP TRIGGER IF EXISTS ${n}_ins ON ${t};
DROP TRIGGER IF EXISTS ${n}_upd ON ${t};
DROP TRIGGER IF EXISTS ${n}_del ON ${t};
CREATE TRIGGER ${n}_ins AFTER INSERT ON ${t} REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.dide_feed_notify_new();
CREATE TRIGGER ${n}_upd AFTER UPDATE ON ${t} REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.dide_feed_notify_new();
CREATE TRIGGER ${n}_del AFTER DELETE ON ${t} REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.dide_feed_notify_old();
`;
}

/** Creates the notify functions and triggers (idempotent, safe with several workers). */
async function ensureFeedTriggers(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(458458)');
    await client.query(FEED_FUNCTION_SQL);
    for (const t of FEED_TRIGGER_TABLES) await client.query(feedTriggerSql(t));
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch { /* ignore */ }
    throw e;
  } finally {
    client.release();
  }
}

/**
 * In-process data version. It goes up by one for every change notification. While the
 * LISTEN connection is down the version is "not ready" and callers must skip caching and
 * 304s, because a change could be missed. Every (re)connect also bumps the version, so
 * nothing cached before a gap is served after it. maxAgeMs is a safety net: entries are
 * never served longer than that even if a notification were lost.
 */
class FeedVersion {
  constructor({ maxAgeMs = 60000, now = () => Date.now() } = {}) {
    this.version = 0;
    this.ready = false;
    this.maxAgeMs = maxAgeMs;
    this.now = now;
    this.changedAt = now();
    this.notifications = 0;
  }

  bump() {
    this.version += 1;
    this.changedAt = this.now();
  }

  /** Version string used in cache keys and ETags; includes a max-age epoch. */
  current() {
    const epoch = this.maxAgeMs > 0 ? Math.floor(this.now() / this.maxAgeMs) : 0;
    return `${this.version}.${epoch}`;
  }

  setReady(ready) {
    if (ready !== this.ready) this.bump();
    this.ready = ready;
  }
}

/**
 * Keeps a dedicated LISTEN connection open and reconnects with back-off.
 * Returns { version, stop }.
 */
function startFeedListener(pool, { maxAgeMs = 60000, log = console, retryMs = 2000 } = {}) {
  const version = new FeedVersion({ maxAgeMs });
  let client = null;
  let stopped = false;
  let timer = null;

  const scheduleReconnect = () => {
    if (stopped || timer) return;
    timer = setTimeout(() => { timer = null; connect(); }, retryMs);
    if (timer.unref) timer.unref();
  };

  const onLost = (why) => {
    version.setReady(false);
    if (client) {
      try { client.removeAllListeners('notification'); client.release(true); } catch { /* ignore */ }
      client = null;
    }
    if (!stopped) {
      log.warn(`[FEED] change listener lost (${why}); caching paused, reconnecting`);
      scheduleReconnect();
    }
  };

  async function connect() {
    if (stopped) return;
    try {
      client = await pool.connect();
      client.on('notification', (msg) => {
        if (msg.channel === FEED_CHANNEL) { version.notifications += 1; version.bump(); }
      });
      client.on('error', (e) => onLost(e.message));
      client.on('end', () => onLost('connection ended'));
      await client.query(`LISTEN ${FEED_CHANNEL}`);
      version.setReady(true);
    } catch (e) {
      onLost(e.message);
    }
  }

  connect();

  return {
    version,
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      version.setReady(false);
      if (client) {
        try { await client.query(`UNLISTEN ${FEED_CHANNEL}`); } catch { /* ignore */ }
        try { client.release(); } catch { /* ignore */ }
        client = null;
      }
    },
  };
}

module.exports = {
  BUILD_ID,
  parseBbox,
  bboxKey,
  makeEtag,
  etagMatches,
  FeedCache,
  buildEntry,
  singleFlight,
  throttleAsync,
  FEED_CHANNEL,
  FEED_FUNCTION_SQL,
  FEED_TRIGGER_TABLES,
  feedTriggerSql,
  ensureFeedTriggers,
  FeedVersion,
  startFeedListener,
};
