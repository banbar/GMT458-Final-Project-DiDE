# BlindSpot: measured local JMeter investigation

**Elif Ertuğrul - 2220674019 - GMT458 Web GIS**

The following results are from the student's actual Windows run, not from inherited Artillery data
or the development environment's mock-server smoke tests. The source archive was
`2026-12-30T20-58-11-158Z_c697b409.zip`. Its fingerprint and independent CSV verification are recorded
in [verification.json](results/local-2026-12-30/verification.json).

## Environment and scope

| Item | Recorded value |
| --- | --- |
| Start | 2026-12-30 20:58:11.160 UTC / 23:58:11.160 Europe/Istanbul |
| Target | `http://127.0.0.1:3001` - existing local Docker live-mode application |
| Client OS | Windows_NT 10.0.26300, x64 |
| Logical processors / total memory | 8 / 21,247,614,976 bytes reported by the launcher |
| Java / JMeter | Temurin OpenJDK 21.0.13.1 LTS / Apache JMeter 5.6.3 |
| Launcher Node.js | v24.18.0; not the API's Node.js version |
| Application runtime | Dockerfile uses the Node.js 22 image family; exact container patch version was not captured by this benchmark |
| Dataset | 64 pilot cells; 1 existing `litter` TEST observation, not field evidence |
| Authentication | One ordinary, verified DiDE account; shared across the concurrent reader threads |

Both JMeter and the Docker-hosted application/database used the same computer. These results measure
local API requests, not Internet/HTTPS latency or browser map rendering. No OSM tile requests were sent.

## Reproducible workload

The non-GUI plan is [jmeter/blindspot-read.jmx](jmeter/blindspot-read.jmx). Each loop sends:

1. `GET /api/blindspot/coverage?topic=litter&days=30`.
2. `GET /api/blindspot/history/B-1-1?topic=litter`.

Both requests must return HTTP 200. Assertions also require a 64-feature GeoJSON FeatureCollection
for coverage and a JSON list for history. An empty history list is valid. Keep-alive is enabled.
Each thread waits 500 ms before each request. Connection timeout is 5 s and response timeout is 15 s.

| Scenario | Concurrent reader threads | Loops per thread | Ramp-up | Expected HTTP samples |
| --- | ---: | ---: | ---: | ---: |
| `baseline_1_reader` | 1 | 30 | 1 s | 60 |
| `concurrent_10_readers` | 10 | 30 | 10 s | 600 |

The two scenarios ran sequentially, each in a new JMeter process with a 512 MiB maximum heap.
There was no dedicated controlled warm-up phase. One normal login and four preparation GET requests
were outside the measured sample counts. No observation writes, account registration, password-reset
or SMTP requests were included. Ten threads do **not** mean ten distinct registered users.

## Aggregate results

| Readers | Samples | Errors | Mean ms | Median ms | p95 ms | Max ms | Requests/s |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 60 | 0 (0%) | 7.42 | 7 | 11 | 38 | 1.96 |
| 10 | 600 | 0 (0%) | 6.95 | 6 | 11 | 85 | 15.71 |

Across both runs, all **660 samples returned HTTP 200 and passed the recorded assertions**.
Throughput is samples divided by the interval from the first sample's start to the last sample's end:
30.681 seconds for the one-reader run and 38.197 seconds for the ten-reader run. Think time and ramp-up
affect this closed workload; throughput is not a maximum service-capacity claim.

## Per-endpoint results

| Readers | Endpoint | Samples | Mean ms | p95 ms | Max ms |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | Coverage | 30 | 9.13 | 12 | 38 |
| 1 | History | 30 | 5.70 | 8 | 8 |
| 10 | Coverage | 300 | 8.15 | 13 | 85 |
| 10 | History | 300 | 5.75 | 9 | 12 |

The combined p95 is computed from the combined samples, not by averaging endpoint percentiles.
The summary uses the nearest-rank estimator. JMeter's dashboard uses a different estimator:
its combined p95 is **11.95 ms for the baseline** and **11.00 ms for ten readers**, versus
11 ms in both nearest-rank summaries. For baseline coverage, the dashboard reports 23.70 ms
versus the nearest-rank value of 12 ms. These differences are retained, not overwritten;
with few samples and an outlier, the choice of percentile estimator matters. Counts, means
and throughput agree between the CSV recomputation and JMeter statistics.

## Screenshots from the submitted reports

These images are cropped browser renders of the actual submitted JMeter HTML reports. Their numeric
content was not edited. They are not reconstructions of the Windows terminal or a hosted-site test.
Cropping excludes the dashboard's local user-folder paths and other unrelated panels.

![One-reader JMeter statistics](../images/ss/jmeter-local-1-reader-statistics.png)

*Figure 1. Original JMeter statistics panel for the 60-sample baseline.*

![Ten-reader JMeter statistics](../images/ss/jmeter-local-10-readers-statistics.png)

*Figure 2. Original JMeter statistics panel for 600 samples from ten concurrent reader threads.*

![Ten-reader response-time percentiles](../images/ss/jmeter-local-10-readers-percentiles.png)

*Figure 3. Original response-time percentile graph, rendered from the same uploaded ten-reader report.*

## Interpretation and limitations

The small local workload completed without recorded errors. The ten-reader run did not show a
higher combined p95 in this snapshot, but its maximum latency rose from 38 to 85 ms. The slightly
lower second-run mean (6.95 vs 7.42 ms) is **not** evidence of an optimization, improvement under load,
or a causal speedup. Run order, cache/JIT state and other local activity were not controlled.

Only one run per load was recorded; no confidence interval, saturation search, hosted deployment test,
large-history dataset or write-workload investigation was performed. The dataset is especially small.
The API currently loads selected-topic history into Node.js; these tests do not establish its scaling
behavior for large datasets. No index-before/after comparison or elimination of sampling bias is claimed.

## Raw evidence and rerunning

- [Original run summary](results/local-2026-12-30/SUMMARY.json).
- [Baseline CSV](results/local-2026-12-30/baseline.csv) and [ten-reader CSV](results/local-2026-12-30/concurrent.csv).
- [Baseline JMeter statistics](results/local-2026-12-30/jmeter-statistics-baseline.json) and
  [ten-reader JMeter statistics](results/local-2026-12-30/jmeter-statistics-concurrent.json).
- [Independent recomputation and source hashes](results/local-2026-12-30/verification.json).
- [Browser-readable report](report.html).

`jmeter.log` files, credentials and third-party dashboard JS/font assets are not redistributed in this
update. The raw CSVs are unmodified copies. To regenerate full JMeter dashboards with your own JMeter:

```sh
jmeter -g performance/results/local-2026-12-30/baseline.csv -o baseline-dashboard
jmeter -g performance/results/local-2026-12-30/concurrent.csv -o concurrent-dashboard
```

Use a new output directory each time. On Windows, use the full path to your installation's
`bin/jmeter.bat` if it is not on PATH. These commands generate reports from existing CSVs; they do not
repeat the load test. To run a new authorized local measurement, open
`performance/jmeter/BASLAT_WINDOWS.cmd`. It prompts privately for your normal DiDE login; no secret
is stored in the JMX or passed on the Java command line. It requires existing local live mode and
refuses to substitute the in-memory demo.

## References

- Apache JMeter: CLI and requirements, https://jmeter.apache.org/usermanual/get-started.html
- Apache JMeter: dashboard and percentile caveat, https://jmeter.apache.org/usermanual/generating-dashboard.html

The public [HTTPS demo](https://elif-blindspot-demo.onrender.com/blindspot.html) was deployed later;
these CSVs still measure the local authenticated Docker application, not that hosted demo.
See [deployment evidence](../docs/HOSTED_DEMO.md). CI/CD and upstream-PR status are documented
separately in the root report. The instructor's updated instruction, as relayed by the student,
does not require a separate personal AI-reflection file.
