# Local JMeter workload

Start DiDE with the Ankara test database on port 3000. Install Apache JMeter and use Python 3.9+ from an interactive terminal at the repository root.

1. Run `python3 performance/run.py` for a five-second smoke test.
2. Run `python3 performance/run.py --full` after it passes.
3. Open each HTML report in `performance/runs/<timestamp>-full/u<N>/html/index.html`. Save screenshots of Statistics and Response Times under images/ss/after. Check the CSV before publishing only the summary and selected screenshots.

One supervisor signs in to the local API with password and TOTP before the timed runs. JMeter receives the session token through the process environment. The plan runs 1, 10, 50 and 100 virtual clients sharing this account. Each stage runs for 30 seconds including a five-second ramp. Each client waits 500 ms before each GET request. Keep the dataset unchanged. No browser rendering, login latency or map tiles are measured.

The request selects all point events with a 2,000 m DBSCAN radius and a minimum of three points. The assertion checks HTTP 200, the preflight count and the shape of every point. The summary includes all samples, with a separate error percentage. P95 uses nearest rank. Throughput uses the span from the first sample start to the final completion. Measurements include ramp-up. A run stops before the next stage on errors or a missing thread peak.

The generator, database and server share one machine. These timings describe this local setup. Repeat the runs for variability estimates. Do not publish credentials, raw logs or session data.
