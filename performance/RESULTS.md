# Performance results – DiDE `/api/events_all`

**Setup:** JMeter 5.6.3 (non-GUI), app + PostGIS in Docker on a MacBook Air (Apple Silicon),
50,000 synthetic events (`performance/seed_events.sql`), 5 loops per user, 5 s ramp-up.
`run_jmeter.sh` writes raw data (`results/*.jtl`) and HTML dashboards (`results/*_html/`); the full results and
screenshots of this run are in the [project report](https://github.com/rabiademr/GMT458-Final-Project-DiDE/blob/2210674008-spatial-index-bbox/README.md).

![Before vs after](jmeter_comparison.png)

## What the map requests

| | Old map (before) | New map (after) |
|---|---|---|
| Request | `GET /api/events_all` (every event) | `GET /api/events_all?bbox=…` (visible area + margin) |
| Events returned (Yenimahalle street view) | 50,000 | 1,077 |
| JSON size | 27.5 MB | 0.59 MB |
| Bytes on the wire (gzip) | 1.63 MB | 36 KB |
| PostGIS plan | – | `Bitmap Index Scan on event_active_geom_gix`, 2 ms |
| City-wide view (zoom 12, >2,000 events in view) | 50,000 points, 27.5 MB | 239 grid clusters (`ST_SnapToGrid`), 15 KB, 0.1 s |

## Load test: map-loading request

| Users | Before mean | After mean | Before p95 | After p95 | Before throughput | After throughput | Before errors | After errors |
|---|---|---|---|---|---|---|---|---|
| 10 | 2,239 ms | 16 ms | 3,323 ms | 30 ms | 1.9 /s | 11.0 /s | 0 % | 0 % |
| 20 | 4,723 ms | 15 ms | 8,251 ms | 28 ms | 1.9 /s | 20.8 /s | 0 % | 0 % |
| 40 | 9,372 ms | 11 ms | 18,003 ms | 14 ms | 2.0 /s | 40.8 /s | 3.5 % (HTTP 500) | 0 % |

*Before* = request 1 of the `before` runs (what the old map sends). *After* = the `after_viewport` runs
(`INCLUDE_ALL=false`, only what the new map sends). Before the change the server is saturated:
throughput stays at ~2 requests/s whatever the number of users, so response time grows linearly
with the load and requests start failing at 40 users. After the change throughput grows with the
number of users (the server is not saturated at 40 users) and response time stays flat.

## Mixed run (both requests in the same test)

The `after` runs send both the old all-events request and the new bbox request. Because Node.js
serialises the 27 MB responses on one thread, the small bbox requests wait behind the large ones
(bbox mean 644 / 1,436 / 3,012 ms for 10 / 20 / 40 users), but the server still serves twice the
requests per second as before (7.0–7.5 /s vs 3.6–3.9 /s) with no errors. This shows that the
remaining callers of the unfiltered endpoint (admin tables) should also be paginated in the future.

## Browser

| Before | After |
|---|---|
| ![before](https://github.com/rabiademr/GMT458-Final-Project-DiDE/raw/2210674008-spatial-index-bbox/images/ss/before_browser_crash_50k.png) | ![after](https://github.com/rabiademr/GMT458-Final-Project-DiDE/raw/2210674008-spatial-index-bbox/images/ss/after_browser_viewport_50k.png) |
| Safari reloaded the page because it ran out of memory (50,000 markers). | Only the events of the visible area are loaded; zooming and panning stay smooth. Zoomed out, the server sends grid clusters. |
