# 2220674058 • Add Environmental Time Machine to DiDE

We add a timeline link near the profile export button. We group point reports by month or year and compare two periods. We also add a heat map, a CSV download and a local test point tool. We keep the original database and login code.

Run `node --test timeline/time.test.mjs` and `node timeline/start.mjs`. Open http://localhost:8080/timeline/ and check that the sample shows 36 vs 24 (+12). See README for the JMeter tests and Docker steps.

The sample is synthetic. The separate service runs the timeline only.
