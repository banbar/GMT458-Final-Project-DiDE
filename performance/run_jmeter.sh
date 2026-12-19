#!/usr/bin/env bash
# Runs the DiDE load test for several numbers of simultaneous users.
# Usage:  ./performance/run_jmeter.sh before     (old code)
#         ./performance/run_jmeter.sh after      (with bbox + indexes)
#         INCLUDE_ALL=false ./performance/run_jmeter.sh after_viewport   (only what the new map requests)
#         PROTOCOL=https HOST=dide-rabia.onrender.com PORT=443 USERS="10 20" INCLUDE_ALL=false \
#           ./performance/run_jmeter.sh live_viewport                    (the deployed site)
# Results: performance/results/<label>_<N>u.jtl and an HTML dashboard per run
#          (open performance/results/<label>_<N>u_html/index.html in a browser).
set -euo pipefail

LABEL="${1:?give a label, e.g. before or after}"
USERS="${USERS:-10 20 40}"     # simultaneous users per run
LOOPS="${LOOPS:-5}"            # each user repeats both requests this many times
HOST="${HOST:-localhost}"
PORT="${PORT:-3000}"
PROTOCOL="${PROTOCOL:-http}"
INCLUDE_ALL="${INCLUDE_ALL:-true}"   # false → only the viewport (bbox) request, like the new map

command -v jmeter >/dev/null || { echo "jmeter not found – install it (brew install jmeter) or fix PATH"; exit 1; }

cd "$(dirname "$0")"
mkdir -p results

# 27 MB responses need more memory than JMeter's default 1 GB heap
export HEAP="${HEAP:--Xms1g -Xmx3g}"

for N in $USERS; do
  OUT="results/${LABEL}_${N}u"
  rm -rf "${OUT}.jtl" "${OUT}_html"
  echo "=== ${LABEL}: ${N} users x ${LOOPS} loops ==="
  jmeter -n -t dide_load_test.jmx \
    -Jprotocol="$PROTOCOL" -Jhost="$HOST" -Jport="$PORT" -Jthreads="$N" -Jrampup=5 -Jloops="$LOOPS" -Jinclude_all="$INCLUDE_ALL" \
    -l "${OUT}.jtl" -e -o "${OUT}_html" 2>&1 | grep -E "^summary =|Tidying|end of run" || true
  # short pause so the server is idle before the next run
  sleep 10
done

echo
echo "Done. Dashboards:"
for N in $USERS; do echo "  performance/results/${LABEL}_${N}u_html/index.html"; done
