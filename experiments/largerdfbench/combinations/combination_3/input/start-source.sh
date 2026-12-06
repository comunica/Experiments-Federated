#!/usr/bin/env bash
# Start the SPARQL endpoint of a source on localhost, after loading its dataset if needed.
# Usage: start-source.sh <source type> <dataset> <port> <output directory>
set -euo pipefail
source "$(dirname "$0")/container.sh"

type=$1
dataset=$2
port=$3
output=$4

bash "$(dirname "$0")/load-source.sh" "$type" "$dataset"

case "$type" in
  oxigraph)
    # Read-only, as the queries do not change the data
    run_container "source-$dataset" "$output" --user "$(id -u):$(id -g)" -v "$PWD/generated/oxigraph/$dataset:/data" \
      "$OXIGRAPH_IMAGE" serve-read-only --location /data --bind "127.0.0.1:$port" \
      ${SOURCE_QUERY_TIMEOUT:+--timeout-s "$SOURCE_QUERY_TIMEOUT"}
    ;;
  qlever)
    # Without the result cache, which would answer the repeated requests of the measured rounds,
    # with up to 8 queries at the same time instead of 1, and with the memory for queries of experiments-centralized
    run_container "source-$dataset" "$output" --user "$(id -u):$(id -g)" -v "$PWD/generated/qlever/$dataset:/index" -w /index \
      "$QLEVER_IMAGE" qlever-server -i index -p "$port" -j 8 -m 5G -s "${SOURCE_QUERY_TIMEOUT:-$QUERY_TIMEOUT}s" \
      --set-runtime-parameter disable-caching=true
    ;;
  # TODO: Comunica over HDT files ('comunica-hdt'), once the HDT optimizations of Comunica are merged,
  # with the HDT actor as in the comunica-hdt engine of https://github.com/comunica/experiments-centralized.
  # TODO: let the sources expose VoID descriptions (with --emitVoid for Comunica), for the federation engines that use them.
  *)
    echo "Unknown source type: $type" >&2
    exit 1
    ;;
esac
