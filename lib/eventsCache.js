// lib/eventsCache.js
// Helpers used by GET /api/events_all:
//   parseBbox()          -> validates the optional ?bbox=minLng,minLat,maxLng,maxLat parameter
//   createResponseCache  -> small in-memory cache for the anonymous (public) event list
//
// Why only anonymous responses? Every visitor who is not logged in receives exactly the
// same list. A logged-in user's list contains personal fields (is_mine, i_agreed), so it
// must never be shared through a cache.

const crypto = require('crypto');
const zlib = require('zlib');
const { promisify } = require('util');

const gzip = promisify(zlib.gzip);

// Returns null when no bbox was requested, an object when it is valid,
// and throws a RangeError when it is malformed (the route answers 400).
function parseBbox(raw) {
  if (raw === undefined || raw === '') return null;
  const parts = String(raw).split(',');
  const nums = parts.map((p) => (p.trim() === '' ? NaN : Number(p)));
  if (nums.length !== 4 || !nums.every(Number.isFinite)) {
    throw new RangeError('bbox must be minLng,minLat,maxLng,maxLat');
  }
  const [minLng, minLat, maxLng, maxLat] = nums;
  if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) {
    throw new RangeError('bbox is outside of the WGS84 range');
  }
  if (minLng >= maxLng || minLat >= maxLat) {
    throw new RangeError('bbox minimum values must be smaller than its maximum values');
  }
  return { minLng, minLat, maxLng, maxLat };
}

// ttlMs: how long an entry may be served, even if no write was noticed (e.g. manual SQL).
function createResponseCache({ ttlMs, now = Date.now }) {
  let entry = null;      // { json, gz, etag, expires }
  let pending = null;    // the running rebuild, shared by simultaneous requests
  let generation = 0;    // increased by clear(); detects a write during a rebuild

  async function rebuild(build) {
    const startedAt = generation;
    const json = JSON.stringify(await build());
    const fresh = {
      json,
      gz: await gzip(json),
      etag: `"e-${crypto.createHash('sha1').update(json).digest('hex').slice(0, 20)}"`,
      expires: now() + ttlMs,
    };
    // If an event was added/edited meanwhile, this list may already be old: do not keep it.
    if (startedAt === generation) entry = fresh;
    return fresh;
  }

  return {
    async get(build) {
      if (entry && now() < entry.expires) return entry;
      if (!pending) {
        const current = rebuild(build).finally(() => {
          if (pending === current) pending = null;
        });
        pending = current;
      }
      return pending;
    },
    clear() {
      generation += 1;
      entry = null;
      pending = null;
    },
  };
}

module.exports = { parseBbox, createResponseCache };
