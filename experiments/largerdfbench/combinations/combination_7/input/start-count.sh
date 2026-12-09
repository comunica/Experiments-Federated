#!/usr/bin/env bash
# Start proxies on localhost that count the bytes between the federation engine and the sources (count-bytes.js),
# and serve the counts as JSON on a port, for sparql-benchmark-runner to record the bytes of each query.
# Usage: start-count.sh <counters port> <output directory> <listen port>:<upstream port>[:void]...
set -euo pipefail
source "$(dirname "$0")/container.sh"

port=$1
output=$2
shift 2

script="$(cd "$(dirname "$0")" && pwd -P)/count-bytes.js"
run_container count "$output" -v "$script:/count-bytes.js:ro" "$NODE_IMAGE" node /count-bytes.js "$port" "$@"
