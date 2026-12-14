#!/usr/bin/env bash
# Before/after load test of GET /api/events_all with Apache JMeter.
#
# For every dataset size it seeds the database, then runs the same JMeter plan against
#   baseline = upstream DiDE (commit 6606e85), started from BASELINE_DIR
#   feedcache = this branch
# in two visitor modes: FRESH=true (first visit, no browser cache) and FRESH=false
# (returning visitor that revalidates with If-None-Match).
# Only one server runs at a time so both get the same CPU.
#
# Usage (from the repository root):
#   PSQL="docker exec -i dide-pg psql -U postgres -d dide_db" \
#   BASELINE_DIR=../baseline perf/run_benchmarks.sh
#
# Environment: SIZES (default "1000 10000 50000"), THREADS (100), DURATION (60), RAMP (10),
#              HEAP (JMeter JVM heap, default -Xmx4g)
set -euo pipefail

PSQL=${PSQL:?set PSQL to a psql command for the DiDe database}
BASELINE_DIR=${BASELINE_DIR:?set BASELINE_DIR to a checkout of upstream DiDe}
SIZES=${SIZES:-"1000 10000 50000"}
THREADS=${THREADS:-100}
DURATION=${DURATION:-60}
RAMP=${RAMP:-10}
OUT=perf/results
# JMeter keeps response data in memory; give it room so the client is never the bottleneck.
export HEAP=${HEAP:-"-Xms1g -Xmx4g -XX:MaxMetaspaceSize=256m"}
mkdir -p "$OUT/reports"

wait_up() { for _ in $(seq 1 60); do curl -fs "http://localhost:$1/health" >/dev/null && return 0; sleep 1; done; echo "server on $1 did not start" >&2; return 1; }
port_free() { ! lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

start_server() {  # $1 dir  $2 port  $3 logfile
  port_free "$2" || { echo "port $2 is already in use" >&2; exit 1; }
  ( cd "$1" && PORT=$2 CORS_ORIGIN="http://localhost:$2" exec node index.js >"$3" 2>&1 ) &
  echo $! >"$3.pid"
  wait_up "$2"
  # make sure the process that answers is the one we started
  lsof -nP -iTCP:"$2" -sTCP:LISTEN -t | grep -qx "$(cat "$3.pid")" || { echo "unexpected process on $2" >&2; exit 1; }
  sleep 3
}

# index.js shuts down gracefully (pool.end waits for queued queries), which can take minutes
# after an overload; wait for it, then force it, so the next run starts on an idle machine.
stop_server() {  # $1 logfile  $2 port
  local pid; pid=$(cat "$1.pid")
  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  kill -9 "$pid" 2>/dev/null || true
  for _ in $(seq 1 10); do port_free "$2" && break; sleep 1; done
  rm -f "$1.pid"; sleep 5
}

for n in $SIZES; do
  echo "== seeding $n events"
  $PSQL -v n="$n" < perf/seed/seed_events.sql >/dev/null
  for version in baseline feedcache; do
    if [ "$version" = baseline ]; then dir=$BASELINE_DIR; port=3001; else dir=.; port=3000; fi
    log="$OUT/server-$version.log"
    start_server "$dir" "$port" "$PWD/$log"
    for fresh in true false; do
      mode=$([ "$fresh" = true ] && echo first-visit || echo returning)
      name="n${n}-${version}-${mode}"
      echo "== $name"
      rm -rf "$OUT/$name.jtl" "$OUT/reports/$name"
      jmeter -n -t perf/jmeter/citizen_map.jmx \
        -JPORT="$port" -JTHREADS="$THREADS" -JRAMP="$RAMP" -JDURATION="$DURATION" -JFRESH="$fresh" \
        -Jjmeter.reportgenerator.overall_granularity=2000 \
        -l "$OUT/$name.jtl" -j "$OUT/$name.jmeter.log" -e -o "$OUT/reports/$name" | grep -E "^summary =" || true
    done
    stop_server "$PWD/$log" "$port"
  done
done
python3 perf/summarize.py "$OUT" > "$OUT/summary.md"
cat "$OUT/summary.md"
