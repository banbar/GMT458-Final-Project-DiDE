#!/usr/bin/env bash
set -euo pipefail
mkdir -p performance/results
for users in 10 25 50; do
  dir="performance/results/u${users}-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$dir"
  jmeter -n -t performance/point-quality.jmx -Jhost=localhost -Jport=3000 -Jprotocol=http -Jusers="$users" -Jramp=10 -Jloops=10 -l "$dir/results.jtl" -e -o "$dir/html"
done
