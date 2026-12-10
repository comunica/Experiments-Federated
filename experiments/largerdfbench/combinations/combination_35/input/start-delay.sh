#!/usr/bin/env bash
# Start proxies on localhost that delay the traffic between the federation engine and the sources,
# as if the sources were elsewhere on the internet, with Toxiproxy.
# Each direction is delayed by half of the round-trip delay, plus or minus a uniform jitter, so that each request
# and its response take about one round trip more.
# Usage: start-delay.sh <round-trip delay in ms> <jitter per direction in ms> <output directory> <listen port>:<upstream port>...
set -euo pipefail
source "$(dirname "$0")/container.sh"

rtt=$1
jitter=$2
output=$3
shift 3

# The proxies start disabled, so that they only accept connections once their delay is set
mkdir -p "$output"
config="$PWD/$output/toxiproxy.json"
proxies=()
for ports in "$@"; do
  proxies+=("{\"name\":\"${ports%%:*}\",\"listen\":\"127.0.0.1:${ports%%:*}\",\"upstream\":\"127.0.0.1:${ports##*:}\",\"enabled\":false}")
done
(IFS=,; echo "[${proxies[*]}]") > "$config"

# Set the delay of each proxy and enable it, once the API of Toxiproxy is up
(
  api=http://127.0.0.1:8474
  for _ in $(seq 1 120); do curl -sf -o /dev/null "$api/version" && break; sleep 0.5; done
  for ports in "$@"; do
    for stream in upstream downstream; do
      curl -sf -o /dev/null -X POST "$api/proxies/${ports%%:*}/toxics" -H 'content-type: application/json' \
        -d "{\"name\":\"delay-$stream\",\"type\":\"latency\",\"stream\":\"$stream\",\"attributes\":{\"latency\":$((rtt / 2)),\"jitter\":$jitter}}"
    done
    curl -sf -o /dev/null -X POST "$api/proxies/${ports%%:*}" -H 'content-type: application/json' -d '{"enabled":true}'
  done
) &

# Only warnings are logged, as Toxiproxy otherwise logs each connection, and the jitter has a fixed seed.
run_container delay "$output" -e LOG_LEVEL=warn -v "$config:/config.json:ro" "$TOXIPROXY_IMAGE" \
  -host 127.0.0.1 -port 8474 -config /config.json -seed 1
