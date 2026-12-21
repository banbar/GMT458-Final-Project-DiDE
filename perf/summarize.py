#!/usr/bin/env python3
"""Summarise JMeter .jtl files from perf/run_benchmarks.sh into a Markdown table and a CSV."""
import csv
import glob
import os
import statistics
import sys

out = sys.argv[1] if len(sys.argv) > 1 else "perf/results"
rows = []
for path in sorted(glob.glob(os.path.join(out, "n*-*.jtl"))):
    name = os.path.basename(path)[:-4]
    n, version, mode = name.split("-", 2)
    samples = list(csv.DictReader(open(path, newline="")))
    if not samples:
        continue
    t0 = min(int(s["timeStamp"]) for s in samples)
    t1 = max(int(s["timeStamp"]) + int(s["elapsed"]) for s in samples)
    secs = max((t1 - t0) / 1000, 1e-9)
    feed = [s for s in samples if s["label"] == "GET /api/events_all"]
    el = sorted(int(s["elapsed"]) for s in feed)

    def pct(p):
        return el[min(len(el) - 1, int(round(p / 100 * (len(el) - 1))))] if el else 0

    rows.append({
        "events": int(n[1:]),
        "version": version,
        "visitor": mode,
        "pages_per_s": round(len(feed) / secs, 1),
        "requests_per_s": round(len(samples) / secs, 1),
        "feed_median_ms": pct(50),
        "feed_p95_ms": pct(95),
        "feed_p99_ms": pct(99),
        "feed_mean_ms": round(statistics.mean(el), 1) if el else 0,
        "feed_304_share": round(sum(s["responseCode"] == "304" for s in feed) / max(len(feed), 1), 3),
        "errors": sum(s["success"] != "true" for s in samples),
        "feed_MB_received": round(sum(int(s["bytes"]) for s in feed) / 1e6, 1),
    })

if not rows:
    sys.exit("no .jtl files found in " + out)
rows.sort(key=lambda r: (r["events"], r["visitor"], r["version"]))
with open(os.path.join(out, "summary.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

hdr = ["Events", "Visitor", "Version", "Pages/s", "Feed median (ms)", "Feed p95 (ms)", "Feed p99 (ms)",
       "304 share", "Errors", "Feed MB received"]
print("| " + " | ".join(hdr) + " |")
print("|" + "---|" * len(hdr))
for r in rows:
    print(f"| {r['events']:,} | {r['visitor']} | {r['version']} | {r['pages_per_s']} | {r['feed_median_ms']} | "
          f"{r['feed_p95_ms']} | {r['feed_p99_ms']} | {r['feed_304_share']:.0%} | {r['errors']} | {r['feed_MB_received']} |")
