#!/usr/bin/env bash
# Start a federation engine on localhost, over the given SPARQL endpoints.
# Usage: start-federator.sh <federation engine> <port> <output directory> <SPARQL endpoint...>
# Each query is evaluated without the caches of earlier queries, so that every query includes its source selection.
set -euo pipefail
source "$(dirname "$0")/container.sh"

federator=$1
port=$2
output=$3
shift 3
endpoints=("$@")

case "$federator" in
  comunica)
    # The default configuration: cardinalities from COUNT queries, which fall back to ASK queries for slow sources
    run_container federator "$output" -e "NODE_OPTIONS=--max-old-space-size=$FEDERATOR_MEMORY_MB" "$COMUNICA_IMAGE" \
      "${endpoints[@]/#/sparql@}" -p "$port" -t "$QUERY_TIMEOUT" --invalidateCache
    ;;
  comunica-ask)
    # No COUNT queries, and source pruning with ASK queries (comunica/config-ask.json)
    run_container federator "$output" -e "NODE_OPTIONS=--max-old-space-size=$FEDERATOR_MEMORY_MB" \
      -e COMUNICA_CONFIG=/home/comunica/query-sparql/config/config-ask.json "$COMUNICA_IMAGE" \
      "${endpoints[@]/#/sparql@}" -p "$port" -t "$QUERY_TIMEOUT" --invalidateCache
    ;;
  # TODO: Comunica with cardinalities from the VoID descriptions of the sources, once the sources expose them.
  fedx)
    run_container federator "$output" -e "JAVA_TOOL_OPTIONS=-Xmx${FEDERATOR_MEMORY_MB}m" "$FEDX_IMAGE" \
      --port "$port" --timeout "$QUERY_TIMEOUT" --clear-cache true "${endpoints[@]}"
    ;;
  *)
    echo "Unknown federation engine: $federator" >&2
    exit 1
    ;;
esac
