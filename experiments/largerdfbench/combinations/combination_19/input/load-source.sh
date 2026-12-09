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
store="generated/$type/$dataset"

case "$type" in
  oxigraph|qlever) ;;
  # TODO: Comunica over HDT files ('comunica-hdt'), once the HDT optimizations of Comunica are merged.
  # It needs no loading, apart from the HDT index that Comunica creates on its first start.
  *)
    echo "Unknown source type: $type" >&2
    exit 1
    ;;
esac

if [ -f "$store/.loaded" ]; then
  exit 0
fi
rm -rf "$store"
# The VoID descriptions of start-federator.sh describe the loaded data
rm -rf generated/void
mkdir -p "$store"
start=$(date +%s%N)

# Write the triples of the HDT file to stdout as valid N-Triples, to avoid writing them to disk.
# Without a log, and removed on exit, as hdt2rdf otherwise keeps writing to the log of Docker if the loader fails.
hdt_container="hdt2rdf-$type-$dataset"
trap 'docker rm -f "$hdt_container" > /dev/null 2>&1 || true' EXIT
hdt_triples() {
  docker rm -f "$hdt_container" > /dev/null 2>&1 || true
  docker run --rm --name "$hdt_container" --log-driver none -v "$PWD/generated/datasets:/datasets:ro" "$HDT_IMAGE" \
    hdt2rdf -f ntriples "/datasets/$dataset.hdt" - \
    | node "$(dirname "$0")/repair-ntriples.js"
}

case "$type" in
  oxigraph)
    if [ -f "generated/datasets/$dataset.nt" ]; then
      docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/generated:/generated" "$OXIGRAPH_IMAGE" \
        load --location "/generated/oxigraph/$dataset" --file "/generated/datasets/$dataset.nt"
    else
      hdt_triples | docker run --rm -i --user "$(id -u):$(id -g)" -v "$PWD/generated/oxigraph:/stores" "$OXIGRAPH_IMAGE" \
        load --location "/stores/$dataset" --format nt
    fi
    # Compact the store, as recommended by Oxigraph for read-heavy workloads
    docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/$store:/data" "$OXIGRAPH_IMAGE" optimize --location /data
    ;;
  qlever)
    # The settings of experiments-centralized
    echo '{ "ascii-prefixes-only": false, "num-triples-per-batch": 1000000 }' > "$store/settings.json"
    if [ -f "generated/datasets/$dataset.nt" ]; then
      docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/generated:/generated" -w "/generated/qlever/$dataset" "$QLEVER_IMAGE" \
        qlever-index -i index -s settings.json -F nt -p true -f "/generated/datasets/$dataset.nt"
    else
      hdt_triples | docker run --rm -i --user "$(id -u):$(id -g)" -v "$PWD/$store:/index" -w /index "$QLEVER_IMAGE" \
        qlever-index -i index -s settings.json -F nt -p true
    fi
    ;;
esac

seconds=$(awk "BEGIN { printf \"%.3f\", $(( $(date +%s%N) - start )) / 1e9 }")
bytes=$(( $(du -sk "$store" | cut -f1) * 1024 ))
echo "JBR_INGESTION_TIME_S $seconds"
echo "JBR_STORE_SIZE_BYTES $bytes disk"
[ -f "generated/$type/load-times.csv" ] || echo 'dataset,seconds,bytes' > "generated/$type/load-times.csv"
echo "$dataset,$seconds,$bytes" >> "generated/$type/load-times.csv"
touch "$store/.loaded"
