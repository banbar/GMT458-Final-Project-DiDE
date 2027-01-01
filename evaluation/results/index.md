200000 records, 30 different points, search radius 70.7 m, PostgreSQL 18.6 (Postgres.app), PostGIS 3.6.3. Times are "Execution Time" of EXPLAIN ANALYZE.

| Case | Plan | Median (ms) | 95th percentile (ms) |
|---|---|---|---|
| No spatial index | Parallel Seq Scan on event e | 109.28 | 116.43 |
| GIST on geom (geometry) | Parallel Seq Scan on event e | 99.65 | 111.25 |
| GIST on (geom::geography) | Index Scan using bench_gix on event e | 0.04 | 0.05 |

### EXPLAIN ANALYZE (last point)

**No spatial index**
```
Limit  (cost=1476287.12..1476287.15 rows=10 width=99) (actual time=98.743..101.035 rows=3.00 loops=1)
  Buffers: shared hit=3256
  ->  Sort  (cost=1476287.12..1476287.15 rows=10 width=99) (actual time=98.742..101.034 rows=3.00 loops=1)
        Sort Key: (st_distance((geom)::geography, '0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, true))
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=3256
        ->  Gather  (cost=1000.00..1476286.96 rows=10 width=99) (actual time=0.096..101.030 rows=3.00 loops=1)
              Workers Planned: 1
              Workers Launched: 1
              Buffers: shared hit=3256
              ->  Parallel Seq Scan on event e  (cost=0.00..1475285.96 rows=6 width=99) (actual time=31.630..91.666 rows=1.50 loops=2)
                    Filter: (COALESCE(active, true) AND (event_type = 1) AND st_dwithin((geom)::geography, '0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, '70.71067811865476'::double precision, true))
                    Rows Removed by Filter: 99998
                    Buffers: shared hit=3256
Planning Time: 0.047 ms
Execution Time: 101.046 ms
```

**GIST on geom (geometry)**
```
Limit  (cost=1476287.12..1476287.15 rows=10 width=99) (actual time=97.141..99.467 rows=3.00 loops=1)
  Buffers: shared hit=3256
  ->  Sort  (cost=1476287.12..1476287.15 rows=10 width=99) (actual time=97.141..99.466 rows=3.00 loops=1)
        Sort Key: (st_distance((geom)::geography, '0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, true))
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=3256
        ->  Gather  (cost=1000.00..1476286.96 rows=10 width=99) (actual time=0.094..99.460 rows=3.00 loops=1)
              Workers Planned: 1
              Workers Launched: 1
              Buffers: shared hit=3256
              ->  Parallel Seq Scan on event e  (cost=0.00..1475285.96 rows=6 width=99) (actual time=41.525..90.024 rows=1.50 loops=2)
                    Filter: (COALESCE(active, true) AND (event_type = 1) AND st_dwithin((geom)::geography, '0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, '70.71067811865476'::double precision, true))
                    Rows Removed by Filter: 99998
                    Buffers: shared hit=3256
Planning Time: 0.053 ms
Execution Time: 99.477 ms
```

**GIST on (geom::geography)**
```
Limit  (cost=146.12..146.15 rows=10 width=99) (actual time=0.024..0.024 rows=3.00 loops=1)
  Buffers: shared hit=8
  ->  Sort  (cost=146.12..146.15 rows=10 width=99) (actual time=0.024..0.024 rows=3.00 loops=1)
        Sort Key: (st_distance((geom)::geography, '0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, true))
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=8
        ->  Index Scan using bench_gix on event e  (cost=0.41..145.95 rows=10 width=99) (actual time=0.013..0.023 rows=3.00 loops=1)
              Index Cond: ((geom)::geography && _st_expand('0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, '70.71067811865476'::double precision))
              Filter: (COALESCE(active, true) AND (event_type = 1) AND st_dwithin((geom)::geography, '0101000020E6100000D91597E0DB7240401C41099EEAF24340'::geography, '70.71067811865476'::double precision, true))
              Rows Removed by Filter: 2
              Index Searches: 1
              Buffers: shared hit=8
Planning Time: 0.176 ms
Execution Time: 0.029 ms
```
