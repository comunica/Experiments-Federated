#!/usr/bin/env bash
# Start a federation engine on localhost, over the given SPARQL endpoints.
# Usage: start-federator.sh <federation engine> <port> <output directory> <VoID base URL> <SPARQL endpoint...>
# The VoID base URL is where the engines over VoID descriptions read these, which the container of Comunica serves on
# port 4500: http://localhost:4500/, or the proxies of start-count.sh and start-delay.sh in front of it.
# Each query is evaluated without the caches of earlier queries, so that every query includes its source selection.
set -euo pipefail
source "$(dirname "$0")/container.sh"

federator=$1
port=$2
output=$3
void_base=$4
shift 4
endpoints=("$@")

# Start Comunica over the VoID descriptions of the sources, from which it estimates cardinalities.
# Each description is generated once from its source, and served from the container of Comunica on port 4500,
# as Comunica reads it over HTTP. It refers to the SPARQL endpoint of the source, which Comunica then queries.
# Usage: run_comunica_void <docker run options...>
run_comunica_void() {
  mkdir -p generated/void
  local voids=() endpoint file
  for endpoint in "${endpoints[@]}"; do
    file=$(echo "$endpoint" | sed 's/[^A-Za-z0-9]/_/g').ttl
    [ -f "generated/void/$file" ] || node "$(dirname "$0")/generate-void.js" "$endpoint" "generated/void/$file"
    voids+=("$void_base$file")
  done
  run_container federator "$output" -e "NODE_OPTIONS=--max-old-space-size=$FEDERATOR_MEMORY_MB" \
    -v "$PWD/generated/void:/void:ro" "$@" --entrypoint sh "$COMUNICA_IMAGE" \
    -c 'node serve-void.js /void 4500 & exec node ./bin/http.js "$@"' sh \
    "${voids[@]}" -p "$port" -t "$QUERY_TIMEOUT" --invalidateCache
}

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
  comunica-void)
    # The default configuration, which only sends COUNT queries for the patterns that the descriptions do not cover
    run_comunica_void
    ;;
  comunica-ask-void)
    # No COUNT queries, so the cardinalities of the patterns that the descriptions do not cover are unknown
    run_comunica_void -e COMUNICA_CONFIG=/home/comunica/query-sparql/config/config-ask.json
    ;;
  fedx)
    run_container federator "$output" -e "JAVA_TOOL_OPTIONS=-Xmx${FEDERATOR_MEMORY_MB}m" "$FEDX_IMAGE" \
      --port "$port" --timeout "$QUERY_TIMEOUT" --clear-cache true "${endpoints[@]}"
    ;;
  *)
    echo "Unknown federation engine: $federator" >&2
    exit 1
    ;;
esac
