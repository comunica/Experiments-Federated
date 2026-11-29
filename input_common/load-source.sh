#!/usr/bin/env bash
# Load a dataset into its source, unless this was already done.
# Usage: load-source.sh <source type> <dataset>
# The dataset is read from generated/datasets/<dataset>.nt if it exists (a sample), and otherwise from
# generated/datasets/<dataset>.hdt (the full data).
# The ingestion time and store size are appended to generated/<source type>/load-times.csv.
set -euo pipefail
source "$(dirname "$0")/container.sh"

type=$1
dataset=$2

case "$type" in
  oxigraph)
    store="generated/oxigraph/$dataset"
    if [ -f "$store/.loaded" ]; then
      exit 0
    fi
    rm -rf "$store"
    mkdir -p "$store"
    start=$(date +%s%N)
    if [ -f "generated/datasets/$dataset.nt" ]; then
      docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/generated:/generated" "$OXIGRAPH_IMAGE" \
        load --location "/generated/oxigraph/$dataset" --file "/generated/datasets/$dataset.nt"
    else
      # Stream the triples of the HDT file into the bulk loader, to avoid writing them to disk
      docker run --rm -v "$PWD/generated/datasets:/datasets:ro" "$HDT_IMAGE" \
          hdt2rdf -f ntriples "/datasets/$dataset.hdt" - \
        | docker run --rm -i --user "$(id -u):$(id -g)" -v "$PWD/generated/oxigraph:/stores" "$OXIGRAPH_IMAGE" \
          load --location "/stores/$dataset" --format nt
    fi
    # Compact the store, as recommended by Oxigraph for read-heavy workloads
    docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/$store:/data" "$OXIGRAPH_IMAGE" optimize --location /data
    seconds=$(awk "BEGIN { printf \"%.3f\", $(( $(date +%s%N) - start )) / 1e9 }")
    bytes=$(( $(du -sk "$store" | cut -f1) * 1024 ))
    echo "JBR_INGESTION_TIME_S $seconds"
    echo "JBR_STORE_SIZE_BYTES $bytes disk"
    [ -f generated/oxigraph/load-times.csv ] || echo 'dataset,seconds,bytes' > generated/oxigraph/load-times.csv
    echo "$dataset,$seconds,$bytes" >> generated/oxigraph/load-times.csv
    touch "$store/.loaded"
    ;;
  # TODO: Comunica over HDT files ('comunica-hdt'), once the HDT optimizations of Comunica are merged.
  # It needs no loading, apart from the HDT index that Comunica creates on its first start.
  *)
    echo "Unknown source type: $type" >&2
    exit 1
    ;;
esac
