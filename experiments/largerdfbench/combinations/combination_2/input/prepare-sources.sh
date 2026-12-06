#!/usr/bin/env bash
# Load all datasets in generated/datasets/ into the sources of the given types, which are otherwise loaded when they
# first start during jbr run. This takes most time for the full data, as it is converted from HDT.
# Usage: prepare-sources.sh <source type...>
set -euo pipefail

types=("$@")
[ ${#types[@]} -gt 0 ] || types=(oxigraph qlever)
for type in "${types[@]}"; do
  for file in generated/datasets/*.hdt generated/datasets/*.nt; do
    [ -f "$file" ] || continue
    dataset=$(basename "${file%.*}")
    echo "Loading $dataset into $type"
    bash "$(dirname "$0")/load-source.sh" "$type" "$dataset"
  done
done
