# `buildHotspotQuery`: walkthrough and SQL injection review

Reviewed on 22 December 2026 by Claude at Barış Ersoy's request. Line numbers refer to `lib/hotspots.js` on that date.

## How the query is built

1. **Validation (lines 21–58).** `parseHotspotQuery` runs before any SQL exists. It turns `eps` and `minpts` into numbers inside fixed ranges, `event_type` into an array of positive integers, and keeps dates only if they are real `YYYY-MM-DD` dates. Anything else ends the request with status 400.
2. **Values (line 62).** `eps` and `minpts` always become `$1` and `$2`.
3. **Filters (lines 63–66).** Two conditions are always present: the event is active and has a location. For each optional filter, the value is added to `values` first, and then its position is written into the SQL as `$3`, `$4` or `$5`. The end date is included by comparing with the start of the next day.
4. **`src` (lines 69–73).** Selects the events that pass the filters.
5. **`zone` and `pts` (lines 75–83).** The mean longitude gives the UTM zone: `floor((longitude + 180) / 6) + 1`. The mean latitude chooses the northern (EPSG:326xx) or southern (EPSG:327xx) series. Ankara, near 32.7° E, gives EPSG:32636. The points are then transformed, so one unit is one metre.
6. **`labelled` (lines 84–87).** `ST_ClusterDBSCAN` gives each event a cluster number. Isolated events get `NULL`.
7. **`hulls` (lines 88–94).** Each cluster becomes a convex hull buffered by `eps / 2`.
8. **`mix` (lines 95–106).** Counts the event types in each cluster.
9. **Result (lines 107–122).** Returns totals, noise and clusters as JSON, transformed back to EPSG:4326.

**Density.** `ST_Area` returns square metres because the hull is in UTM. One hectare is 10,000 m², so `density_ha = events * 10000 / area in m²`. The area includes the `eps / 2` buffer, so a larger search distance lowers the density. Compare densities only between results with the same `eps`.

## Where input could reach the SQL text

| Line | Inserted into the text | Can a user control it? |
|---|---|---|
| 64, 65, 66 | `values.length` | No. It is an integer from 3 to 5 counted by the code |
| 72 | `where.join(' AND ')` | No. It holds only the fixed strings from lines 63–66 |
| 85, 91 | `$1::float8`, `$2::int` | Only as bound values, which PostgreSQL never parses as SQL |

There is no other interpolation in the statement. The `pg` library sends text and values separately, and the casts (`::int[]`, `::date`, `::float8`, `::int`) make PostgreSQL refuse a value of the wrong type.

**Conclusion:** no SQL injection path was found. There are two independent protections: validation before the query, and bound parameters inside it.

**Evidence:** a unit test checks that filter values never appear in the SQL text. An integration test sends `1); DROP TABLE public.event; --` through all five parameters, expects status 400, and checks that all 600 events are still there.

## Remaining risks (not SQL injection)

- **Heavy queries.** A supervisor can change a parameter slightly to avoid the cache and start many slow queries. With 50,000 events one query took almost 3 seconds. There is no statement timeout or rate limit.
- **Calling the function directly.** `buildHotspotQuery` does not validate its arguments. They would still be bound safely, but out-of-range values would be accepted. The endpoint always validates first.
