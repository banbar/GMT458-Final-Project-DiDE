# Event Feed Cache for `GET /api/events_all`

## Why

`/api/events_all` is the endpoint that puts events on the map. The citizen landing page calls it
on every visit and every refresh, so in a participatory GIS it is read far more often than events
are written. The Artillery tests already in this repository (`Artillery-Analysis/outputs`) show it
as the bottleneck: at 5,000 virtual citizens the endpoint had a mean response time of 13.4 s,
775 responses failed with HTTP 500 and the test downloaded 4.8 GB.

Reading the handler explained why. For **every** request it:

1. ran an `UPDATE` on `event` (the time-dependent expiry sweep), even when nothing had expired;
2. selected **all** active events with a join and a correlated `EXISTS` per row;
3. for visitors, removed restricted events in JavaScript *after* reading them from the database;
4. serialised and gzipped the full list again (`zlib.gzipSync` blocks the Node event loop).

Nothing in the response changes until someone writes to `event`, `event_type` or `agrees`, so the
same work was repeated thousands of times for an identical result.

## What changed

| Piece | Where | What it does |
|---|---|---|
| Change triggers | `lib/eventFeed.js` (`FEED_FUNCTION_SQL`, `feedTriggerSql`) | Statement-level `AFTER INSERT/UPDATE/DELETE` triggers with transition tables on `event`, `event_type`, `agrees`. They call `pg_notify('dide_feed_changed')` only when at least one row really changed. |
| Data version | `FeedVersion`, `startFeedListener` | Every Node process keeps a dedicated `LISTEN` connection and bumps an in-memory version per notification. NOTIFY is delivered only after `COMMIT`, takes no row lock (no deadlocks between writers) and catches every writer: API, QField ingest, the expiry sweep, other workers and manual edits in pgAdmin. While the listener is down, caching and 304s are switched off; a reconnect bumps the version; `FEED_CACHE_MAX_AGE_MS` bounds the age of any entry as a safety net. |
| Conditional GET | `makeEtag`, `etagMatches` | Weak ETag = hash(build, version, viewer, bbox). `If-None-Match` with the current tag returns **304** before the event query runs. Logged-in users get their own tags (their rows contain `is_mine` and `i_agreed`), so a visitor tag can never validate a user response. `Cache-Control: private, no-cache` keeps shared proxies out and makes browsers revalidate. |
| Shared visitor cache | `FeedCache`, `buildEntry`, `singleFlight` | The anonymous feed is serialised and gzipped once per data version and then served as bytes. When the version changes, concurrent requests share one query instead of all hitting PostgreSQL at once. |
| Visitor filter in SQL | `loadEventFeedRows` in `index.js` | `l."public_" IS TRUE` is part of the `WHERE` clause, so restricted rows never leave the database. |
| Throttled expiry | `throttleAsync` | On reads the expiry `UPDATE` runs at most once per `EXPIRY_SWEEP_INTERVAL_MS` (default 15 s) and never twice at once. The existing 60 s background timer is unchanged. |
| `bbox` filter | `parseBbox` | Optional `?bbox=minLng,minLat,maxLng,maxLat` (WGS84) uses `geom && ST_MakeEnvelope(...)` and the existing GIST index (R-tree). Invalid boxes return 400 `gecersiz_bbox`. |
| Switch | `FEED_CACHE=false` | Restores the original behaviour, for comparisons and troubleshooting. |

The JSON body is identical with the cache on and off; the integration tests compare both modes
row by row, for visitors and for a logged-in user.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `FEED_CACHE` | `true` | `false` disables cache, ETags and throttling |
| `FEED_CACHE_MAX_AGE_MS` | `60000` | upper bound on how long any cached version is used |
| `EXPIRY_SWEEP_INTERVAL_MS` | `15000` | minimum gap between expiry sweeps triggered by reads |

## Trade-offs

- A time-dependent event can stay on the map up to `EXPIRY_SWEEP_INTERVAL_MS` (15 s) after it
  expires; before, the background timer already allowed up to 60 s when nobody was reading.
- Each Node process holds one extra PostgreSQL connection for `LISTEN`.
- Write statements on the three tables run one extra trigger; the trigger only checks the
  transition table and calls `pg_notify`, which is cheap compared with the writes themselves.
- The frontend is unchanged. Browsers revalidate automatically because `fetch()` uses the HTTP
  cache by default, so returning visitors get 304s without any JavaScript change.

## Tests

`test/unit/eventFeed.test.js` (13 tests, no database) and `test/integration/eventsFeed.test.js`
(14 tests on a throw-away PostGIS database, server started twice: cache on and off).

## Load test

JMeter plan `perf/jmeter/citizen_map.jmx`, runner `perf/run_benchmarks.sh`, results
`perf/results/summary.md`.
