import csv
import json
import os
import statistics
from collections import defaultdict

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PERF_DIR = os.path.join(BASE_DIR, "performance")
SS_DIR = os.path.join(BASE_DIR, "images", "ss")
os.makedirs(SS_DIR, exist_ok=True)


def parse_jtl(path):
    by_label = defaultdict(list)
    errors = defaultdict(int)
    min_ts, max_ts, total_count = None, None, 0

    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        for row in csv.DictReader(f):
            label = row.get("label", "unknown")
            elapsed = float(row.get("elapsed", 0))
            ts = float(row.get("timeStamp", 0))
            success = str(row.get("success", "true")).lower() == "true"
            by_label[label].append(elapsed)
            if not success:
                errors[label] += 1
            total_count += 1
            min_ts = ts if min_ts is None else min(min_ts, ts)
            max_ts = (ts + elapsed) if max_ts is None else max(max_ts, ts + elapsed)

    duration_sec = max(0.001, ((max_ts or 0) - (min_ts or 0)) / 1000.0)
    endpoints = {}
    for label, vals in by_label.items():
        s = sorted(vals)
        p95 = s[min(len(s) - 1, int(0.95 * len(s)))]
        endpoints[label] = {
            "count": len(vals),
            "avg_ms": round(statistics.mean(vals), 2),
            "median_ms": round(statistics.median(vals), 2),
            "p95_ms": round(p95, 2),
            "max_ms": round(max(s), 2),
            "error_pct": round((errors[label] / len(vals)) * 100.0, 2),
            "throughput_rps": round(len(vals) / duration_sec, 2),
        }

    all_vals = [v for vals in by_label.values() for v in vals]
    all_s = sorted(all_vals)
    p95_all = all_s[min(len(all_s) - 1, int(0.95 * len(all_s)))] if all_s else 0
    overall = {
        "total_requests": total_count,
        "duration_sec": round(duration_sec, 2),
        "avg_ms": round(statistics.mean(all_vals), 2) if all_vals else 0,
        "p95_ms": round(p95_all, 2),
        "throughput_rps": round(total_count / duration_sec, 2),
        "error_pct": round((sum(errors.values()) / max(1, total_count)) * 100.0, 2),
    }
    return {"overall": overall, "endpoints": endpoints}


def make_charts(before, after):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    labels = sorted(set(before["endpoints"].keys()) & set(after["endpoints"].keys()))
    short_labels = [l.split(" (")[0].replace("GET ", "") for l in labels]

    b_avg = [before["endpoints"][l]["avg_ms"] for l in labels]
    a_avg = [after["endpoints"][l]["avg_ms"] for l in labels]
    b_p95 = [before["endpoints"][l]["p95_ms"] for l in labels]
    a_p95 = [after["endpoints"][l]["p95_ms"] for l in labels]

    x = np.arange(len(labels))
    width = 0.36
    fig, axes = plt.subplots(1, 2, figsize=(13, 5.2), dpi=160)
    fig.patch.set_facecolor("#FAF6EE")

    for ax, b_vals, a_vals, title in [
        (axes[0], b_avg, a_avg, "Average Response Time (ms) — Lower is Better"),
        (axes[1], b_p95, a_p95, "95th Percentile (P95) Latency (ms) — Lower is Better"),
    ]:
        ax.set_facecolor("#FFFFFF")
        r1 = ax.bar(x - width / 2, b_vals, width, label="Before (No PostGIS GiST Index)", color="#DC2626", alpha=0.88)
        r2 = ax.bar(x + width / 2, a_vals, width, label="After (PostGIS GiST Spatial Index)", color="#40916C", alpha=0.94)
        ax.set_title(title, fontsize=11, fontweight="bold", color="#1B4332", pad=10)
        ax.set_xticks(x)
        ax.set_xticklabels(short_labels, rotation=14, ha="right", fontsize=9)
        ax.set_ylabel("Latency (ms)", fontsize=9.5, color="#1B4332")
        ax.grid(axis="y", linestyle="--", alpha=0.35)
        ax.legend(fontsize=8.5, frameon=True)
        for bars in (r1, r2):
            for bar in bars:
                h = bar.get_height()
                ax.annotate(f"{h:.1f}", xy=(bar.get_x() + bar.get_width() / 2, h),
                            xytext=(0, 3), textcoords="offset points", ha="center", va="bottom", fontsize=8)

    fig.suptitle("DiDe-GreenScale (v2) — Apache JMeter PostGIS GiST Benchmark (30 Users, 1,800 Requests)",
                 fontsize=12.5, fontweight="bold", color="#1B4332", y=0.98)
    plt.tight_layout(rect=[0, 0, 1, 0.94])
    plt.savefig(os.path.join(SS_DIR, "jmeter_latency_comparison.png"))
    plt.close(fig)

    fig2, ax2 = plt.subplots(figsize=(8.2, 4.6), dpi=160)
    fig2.patch.set_facecolor("#FAF6EE")
    ax2.set_facecolor("#FFFFFF")
    modes = ["Before\n(No PostGIS GiST Index)", "After\n(PostGIS GiST Spatial Index)"]
    tps = [before["overall"]["throughput_rps"], after["overall"]["throughput_rps"]]
    bars = ax2.bar(modes, tps, width=0.45, color=["#DC2626", "#40916C"], alpha=0.92)
    ax2.set_ylabel("Throughput (Requests / Second)", fontsize=10, color="#1B4332")
    ax2.set_title("DiDe-GreenScale (v2) — Overall Throughput (Apache JMeter)",
                  fontsize=12, fontweight="bold", color="#1B4332", pad=12)
    ax2.grid(axis="y", linestyle="--", alpha=0.35)
    for bar in bars:
        h = bar.get_height()
        ax2.annotate(f"{h:.1f} req/s", xy=(bar.get_x() + bar.get_width() / 2, h),
                     xytext=(0, 4), textcoords="offset points", ha="center", va="bottom", fontsize=10, fontweight="bold")
    plt.tight_layout()
    plt.savefig(os.path.join(SS_DIR, "jmeter_throughput_comparison.png"))
    plt.close(fig2)


if __name__ == "__main__":
    before = parse_jtl(os.path.join(PERF_DIR, "before_baseline.jtl"))
    after = parse_jtl(os.path.join(PERF_DIR, "after_optimized.jtl"))
    out = {"before": before, "after": after}
    with open(os.path.join(PERF_DIR, "benchmark_summary.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    print(json.dumps(out, indent=2))
    make_charts(before, after)
    print("CHARTS_GENERATED_OK")
