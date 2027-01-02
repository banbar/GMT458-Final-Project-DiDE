# Reproducing the map feed experiment

Use Apache JMeter 5.6.3 with Java, Node.js and a running [local installation](../README.md). The plan targets loopback only. Create one public point for each level before repeating the experiment. The response assertion requires a nonempty response containing the severity field. The original measurements use the synthetic three-record dataset shown in the report.

In PowerShell, from the project root with JMeter on PATH, use a new output directory for each run.

```powershell
$folder = "performance/repeat-" + (Get-Date -Format "yyyyMMdd-HHmmss")
New-Item -ItemType Directory -Path $folder
foreach ($level in 1,5,10) {
  jmeter -n -t performance/public-events.jmx "-Jusers=$level" -l "$folder/events-$level.jtl"
}
node performance/summarize.js $folder
jmeter -g "$folder/events-10.jtl" -o "$folder/dashboard"
```

Open the new dashboard's index.html. The report records elapsed time in milliseconds, the nearest-rank P95, errors and the sample count divided by the interval from the first request start to the last completion. JMeter's own dashboard may interpolate percentile values. The script also checks the highest observed active thread count and the expected number of samples.

To verify the committed results, run `node performance/summarize.js`. To recreate the screenshot from the original data, generate the dashboard in a new empty directory with `jmeter -g performance/events-10.jtl -o performance/repeat-dashboard`. After installing Playwright Chromium, set `$env:CAPTURE_REPORT='1'` in PowerShell and run `npx playwright test performance/dashboard.spec.js`. This replaces the report screenshots. The HTML output is ignored by Git because it contains generated third-party assets.

The files named `users-*.jtl` and `local-homepage.jmx` are the preliminary homepage test. Its five-second ramp-up and ten iterations did not sustain concurrency. It is excluded from the map results.
